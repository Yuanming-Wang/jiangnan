const q = process.argv[2];
const r = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=6`, {
  headers: { 'User-Agent': 'research-script', 'Accept': 'application/vnd.github+json' }
});
const j = await r.json();
if (j.message) console.log('API:', j.message);
(j.items || []).forEach(x => console.log(`${x.stargazers_count} | ${x.full_name} | ${(x.description || '').slice(0, 110)}`));