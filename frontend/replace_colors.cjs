const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else {
      if (file.endsWith('.jsx')) results.push(file);
    }
  });
  return results;
}

const files = walk('./src');

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;

  // Replace background rgba(255,255,255,...) with vars
  content = content.replace(/rgba\(255,255,255,0\.05\)/g, 'var(--hover-tonal)');
  content = content.replace(/rgba\(255,255,255,0\.02\)/g, 'var(--tile-bg)');
  content = content.replace(/rgba\(255,255,255,0\.08\)/g, 'var(--hover-tonal)');
  content = content.replace(/rgba\(255,255,255,0\.1\)/g, 'var(--glass-border)');
  content = content.replace(/rgba\(255,255,255,0\.15\)/g, 'var(--tile-bg)');
  content = content.replace(/rgba\(255,255,255,0\.2\)/g, 'var(--glass-border)');

  // Fix text-white manually by targeting only non-button/non-gradient contexts
  // e.g., in Sidebar it has `text-white` on active pills.
  content = content.replace(/'text-white bg-\[var\(--tile-bg\)\]/g, "'text-[var(--pill-active-text)] bg-[var(--pill-active-bg)]");
  content = content.replace(/'text-white bg-\[var\(--pill-active-bg\)\]/g, "'text-[var(--pill-active-text)] bg-[var(--pill-active-bg)]");

  if(original !== content) {
    fs.writeFileSync(file, content);
    console.log("Updated", file);
  }
});
