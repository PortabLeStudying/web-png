const http = require("http");

const PORT = process.env.PORT || 3000;
const MAX_BODY_BYTES = 15 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function send(res, statusCode, body, contentType = "text/plain; charset=utf-8") {
  res.writeHead(statusCode, {
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        const error = new Error("Request body is too large");
        error.statusCode = 413;
        reject(error);
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function getMultipartBoundary(contentType) {
  const match = /(?:^|;)\s*boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  return match ? (match[1] || match[2]).trim() : null;
}

function getPartFieldName(headerText) {
  const disposition = headerText
    .split(/\r?\n/)
    .find((line) => /^content-disposition:/i.test(line));

  if (!disposition) {
    return null;
  }

  const name = /(?:^|;)\s*name="([^"]+)"/i.exec(disposition);
  return name ? name[1] : null;
}

function findMultipartField(buffer, boundary, fieldName) {
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  let cursor = buffer.indexOf(boundaryBuffer);

  while (cursor !== -1) {
    cursor += boundaryBuffer.length;

    if (buffer.slice(cursor, cursor + 2).equals(Buffer.from("--"))) {
      return null;
    }

    if (buffer.slice(cursor, cursor + 2).equals(Buffer.from("\r\n"))) {
      cursor += 2;
    } else if (buffer[cursor] === 0x0a) {
      cursor += 1;
    }

    const headerEnd = buffer.indexOf(Buffer.from("\r\n\r\n"), cursor);
    if (headerEnd === -1) {
      return null;
    }

    const headerText = buffer.slice(cursor, headerEnd).toString("latin1");
    const dataStart = headerEnd + 4;
    const nextBoundary = buffer.indexOf(Buffer.from(`\r\n--${boundary}`), dataStart);

    if (nextBoundary === -1) {
      return null;
    }

    if (getPartFieldName(headerText) === fieldName) {
      return buffer.slice(dataStart, nextBoundary);
    }

    cursor = nextBoundary + 2;
  }

  return null;
}

function getPngSize(image) {
  if (
    image.length < 24 ||
    !image.slice(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) ||
    image.slice(12, 16).toString("ascii") !== "IHDR"
  ) {
    return null;
  }

  const width = image.readUInt32BE(16);
  const height = image.readUInt32BE(20);

  if (!width || !height) {
    return null;
  }

  return { width, height };
}

async function handleSize2Json(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    send(res, 405, "Method Not Allowed");
    return;
  }

  const boundary = getMultipartBoundary(req.headers["content-type"]);
  if (!boundary) {
    send(res, 400, "Expected multipart/form-data with an image field");
    return;
  }

  try {
    const body = await readBody(req);
    const image = findMultipartField(body, boundary, "image");
    const size = image ? getPngSize(image) : null;

    if (!size) {
      send(res, 400, "Expected a PNG image in multipart field image");
      return;
    }

    send(res, 200, JSON.stringify(size), "application/json; charset=utf-8");
  } catch (error) {
    send(res, error.statusCode || 500, error.statusCode ? error.message : "Internal Server Error");
  }
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (pathname === "/login/" || pathname === "/login") {
    send(res, 200, "1154070");
    return;
  }

  if (pathname === "/size2json/" || pathname === "/size2json") {
    handleSize2Json(req, res);
    return;
  }

  if (pathname === "/") {
    send(res, 200, "OK");
    return;
  }

  send(res, 404, "Not Found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Listening on port ${PORT}`);
});
