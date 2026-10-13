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

  // Replace bg-[rgba(255,255,255,0.05)] with var(--glass-bg)
  content = content.replace(/bg-\[rgba\(255,255,255,0\.05\)\]/g, 'bg-[var(--glass-bg)]');
  content = content.replace(/bg-\[rgba\(255,255,255,0\.02\)\]/g, 'bg-[var(--glass-bg)]');
  content = content.replace(/bg-\[rgba\(255,255,255,0\.08\)\]/g, 'bg-[var(--hover-tonal)]');
  content = content.replace(/bg-\[rgba\(255,255,255,0\.1\)\]/g, 'bg-[var(--hover-tonal)]');
  content = content.replace(/bg-\[rgba\(255,255,255,0\.15\)\]/g, 'bg-[var(--tile-bg)]');
  content = content.replace(/bg-\[rgba\(255,255,255,0\.2\)\]/g, 'bg-[var(--pill-active-bg)]');

  // Replace borders
  content = content.replace(/border-\[rgba\(255,255,255,0\.1\)\]/g, 'border-[var(--glass-border)]');
  content = content.replace(/border-\[rgba\(255,255,255,0\.2\)\]/g, 'border-[var(--glass-border)]');
  
  // Hardcoded text colors
  content = content.replace(/text-white/g, 'text-text'); // but not on gradient buttons? 
  // Let's be careful with text-white on btn-primary. 
  
  if(original !== content) {
    fs.writeFileSync(file, content);
  }
});
