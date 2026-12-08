import http from 'node:http';
import fs from 'node:fs';
fs.mkdirSync('D:/ali_tianchi/shots', { recursive: true });
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.end(); return; }
  const u = new URL(req.url, 'http://x');
  const name = (u.searchParams.get('name') || 'shot').replace(/[^a-z0-9_-]/gi, '');
  let b = '';
  req.on('data', c => b += c);
  req.on('end', () => {
    try {
      const b64 = b.split(',')[1];
      fs.writeFileSync('D:/ali_tianchi/shots/' + name + '.png', Buffer.from(b64, 'base64'));
      res.end('ok');
    } catch (e) { res.statusCode = 500; res.end(String(e)); }
  });
}).listen(4174, () => console.log('shot server on 4174'));