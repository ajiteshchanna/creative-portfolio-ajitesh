// Runs the behaviour suites, three at a time. compare.js is run separately, see README.md.
const { spawn } = require('node:child_process');
const path = require('node:path');

const queue = [['selected-work.js', 'desktop'], ['selected-work.js', 'mobile'], ['selected-work.js', 'narrow'],
  ['covers.js', 'mouse'], ['covers.js', 'touch'], ['selected-work-focus.js'], ['contact-form.js'], ['piano-scroll.js']];
let failed = false;

async function worker() {
  for (let job; (job = queue.shift());) {
    const [file, ...args] = job;
    await new Promise((done) => {
      let output = '';
      const child = spawn(process.execPath, [path.join(__dirname, file), ...args], { timeout: 300000 });
      child.stdout.on('data', (chunk) => { output += chunk; });
      child.stderr.on('data', (chunk) => { output += chunk; });
      child.on('close', (code) => { failed ||= code !== 0; process.stdout.write(output.replace(/^contact \[dev\].*\n/gm, '')); done(); });
    });
  }
}

Promise.all([worker(), worker(), worker()]).then(() => { process.exitCode = failed ? 1 : 0; });
