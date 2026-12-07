const path = require('node:path');
module.exports.paths = () => ({ ffmpeg: path.join(__dirname, '..', 'vendor', 'ffmpeg.exe'), ffprobe: path.join(__dirname, '..', 'vendor', 'ffprobe.exe') });
