const multer = require('multer');

// Memory storage avoids writing temporary files to local disk and keeps uploads snappy
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 35 * 1024 * 1024 // 35MB max per file (photos compressed, videos allowed)
  }
});

module.exports = upload;
