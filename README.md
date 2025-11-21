# LocateX Backend (demo)

Simple Express backend for the LocateX demo. Provides endpoints to add/list people using SQLite and stores uploaded photos in `uploads/`.

Quick start (Windows PowerShell):

```powershell
cd "c:\Users\CHINTU\Downloads\Finding-missing-person-using-AI\backend"
npm install
npm run start
```

API endpoints:
- `GET /api/people` - list all people
- `GET /api/people/:id` - get single person
- `POST /api/people` - add person (form-data, field `photo` for image file)
- `POST /api/people` - add person (form-data, field `photo` for image file). You may include a `descriptor` field (JSON array) to store a face descriptor computed client-side.
- `DELETE /api/people/:id` - delete person

Serving front-end and models:
- The server also serves static files from the project root so you can open `http://localhost:3000/index2.HTML` to access the UI and `/models` will be available for face-api.js model files.

Files:
- `server.js` - main server
- `locatex.db` - SQLite DB (created automatically)
- `uploads/` - uploaded files

Note: This is a demo toy backend. For production, add authentication, validation, rate limiting and sanitize file handling.

Tip: To make face-api.js model loading work, ensure the `models/` folder (already in the project root) is present and contains the model files (e.g., `face_recognition_model-*.bin`, `tiny_face_detector_model-*.bin`, and their manifest JSON files).
