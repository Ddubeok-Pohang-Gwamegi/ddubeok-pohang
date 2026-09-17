import fs from 'fs';
const text = fs.readFileSync('C:/Users/이찬영/.gemini/antigravity-ide/brain/eae0bb1e-1995-45a9-a8d7-ddc3c68881d1/.system_generated/logs/transcript_full.jsonl', 'utf8');
const lines = text.split('\n');
for (const line of lines) {
  if (line.includes('console_logs') || line.includes('captured_logs') || line.includes('error')) {
    try {
      const parsed = JSON.parse(line);
      if (parsed.content && typeof parsed.content === 'string' && (parsed.content.includes('Error') || parsed.content.includes('error'))) {
        const sub = parsed.content.split('\n').filter(l => l.includes('Error') || l.includes('TypeError'));
        if (sub.length) console.log(sub.slice(0, 3));
      }
    } catch {}
  }
}
