// Delivery pass: brings the sound to -14 LUFS and the file to a size phones can share.
import { execFileSync, spawnSync } from 'node:child_process';
import { renameSync } from 'node:fs';

export const finish = (file) => {
  const heard = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=I=-14:TP=-1.5:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const loud = Number(JSON.parse(heard.slice(heard.lastIndexOf('{'), heard.lastIndexOf('}') + 1)).input_i);
  const out = file.replace(/\.mp4$/, '.tmp.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-maxrate', '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p',
    '-af', `volume=${(-14 - loud).toFixed(2)}dB,alimiter=limit=0.84:level=false`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out]);
  renameSync(out, file);
  return loud;
};
