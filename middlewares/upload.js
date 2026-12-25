const multer = require('multer');

// Memory storage avoids writing temporary files to local disk and keeps uploads snappy
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  fileFilter(req,file,cb) {
    const valid=['photos','panorama'].includes(file.fieldname) ? /^image\/(jpeg|png|webp|heic|heif)$/.test(file.mimetype) : /^video\/(mp4|quicktime|webm)$/.test(file.mimetype);
    cb(valid ? null : new Error('Unsupported media type'),valid);
  },
  limits: {
    files: 10, fields: 40, fieldSize: 32 * 1024, fileSize: 35 * 1024 * 1024 // 35MB max per file (photos compressed, videos allowed)
  }
});

module.exports = upload;
