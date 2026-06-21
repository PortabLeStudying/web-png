# size2json service

Минимальное Node.js-приложение для Railway.

## Маршруты

- `GET /login/` возвращает `1154070`
- `POST /size2json/` принимает PNG-файл в поле `image` (`multipart/form-data`) и возвращает JSON:

```json
{"width":123,"height":456}
```

## Railway

Railway запустит приложение командой:

```bash
npm start
```

Корневой адрес для ответа появится после деплоя в Railway в разделе домена, например:

```text
https://your-service.up.railway.app/
```
