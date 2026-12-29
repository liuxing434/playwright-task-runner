import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

let tempFileSequence = 0;

export function readJson(file, fallback = null) {
  let contents;
  try {
    contents = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    return fallback;
  }

  try {
    return JSON.parse(contents);
  } catch {
    return fallback;
  }
}

export function writeJson(file, value) {
  const directory = path.dirname(file);
  fs.mkdirSync(directory, { recursive: true });

  const contents = JSON.stringify(value, null, 2);
  let temporaryFile;
  let descriptor;

  do {
    tempFileSequence += 1;
    temporaryFile = path.join(
      directory,
      `.${path.basename(file)}.${process.pid}.${Date.now()}.${tempFileSequence}.tmp`,
    );
    try {
      descriptor = fs.openSync(temporaryFile, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  } while (descriptor === undefined);

  try {
    fs.writeFileSync(descriptor, contents, 'utf8');
  } catch (error) {
    fs.closeSync(descriptor);
    fs.rmSync(temporaryFile, { force: true });
    throw error;
  }
  fs.closeSync(descriptor);

  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        fs.renameSync(temporaryFile, file);
        break;
      } catch (error) {
        if (
          !['EPERM', 'EEXIST'].includes(error.code)
          || attempt >= 4
        ) {
          throw error;
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }
  } catch (error) {
    fs.rmSync(temporaryFile, { force: true });
    throw error;
  }
}
