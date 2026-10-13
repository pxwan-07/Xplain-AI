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

const files = walk('./src/pages');

// Map of page headers to their respective lucide icon
const pageIcons = {
  'Upload.jsx': 'UploadCloud',
  'DatasetOverview.jsx': 'Database',
  'DataHealth.jsx': 'Activity',
  'Preprocessing.jsx': 'Wrench',
  'FairnessAudit.jsx': 'Scale',
  'ModelPerformance.jsx': 'LineChart',
  'SHAPAnalysis.jsx': 'Target',
  'LIMEAnalysis.jsx': 'Search',
  'Insights.jsx': 'Lightbulb',
  'Report.jsx': 'FileText',
  'Landing.jsx': 'LayoutDashboard'
};

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;
  const basename = path.basename(file);

  // 1. PAGE HERO CARDS
  // Current pattern: 
  // <div className="flex items-center gap-4">
  //   <div className="w-12 h-12 rounded-xl bg-[var(--accent-gradient)] flex items-center justify-center text-white shadow-md shrink-0">
  //      <Icon size={24} />
  //   </div>
  //   <div className="flex flex-col gap-1">
  //     <h1 className="text-4xl font-bold tracking-tight text-text">...</h1>
  //     <p className="text-text-muted font-medium">...</p>
  //   </div>
  // </div>
  // And the parent container usually is:
  // <motion.div variants={itemVariants} className="glass p-8 md:p-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">

  // We change the parent and the icon tile
  content = content.replace(/className="glass p-8 md:p-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6"/g, 
    'className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap"');

  // Change icon tile
  content = content.replace(/className="w-12 h-12 rounded-xl bg-\[var\(--accent-gradient\)\] flex items-center justify-center text-white shadow-md shrink-0"/g, 
    'className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0"');

  // Change h1 to 800 and description max-width 60ch
  content = content.replace(/<h1 className="text-4xl font-bold tracking-tight text-text">/g, 
    '<h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">');
  content = content.replace(/<p className="text-text-muted font-medium">/g, 
    '<p className="text-text-muted font-medium max-w-[60ch] mt-2">');

  // 2. DASHBOARD AUDIT CARDS
  if (basename === 'Landing.jsx') {
    content = content.replace(/className="glass p-5 flex flex-col gap-4 relative overflow-hidden group"/g, 
      'className="glass p-4 sm:p-5 flex flex-col sm:flex-row justify-between sm:items-center gap-4 relative overflow-hidden group"');
    
    // Add border to active
    content = content.replace(/border border-\[var\(--glass-border\)\] hover:border-\[var\(--accent\)\]/g, 
      'border ${auditState?.id === audit.id ? "border-[var(--accent)] shadow-[0_0_15px_rgba(47,123,255,0.2)]" : "border-[var(--glass-border)]"}');
  }

  // 3. EMPTY STATES
  // Current:
  // <div className="glass p-12 text-center animate-slide-up flex flex-col items-center justify-center min-h-\[400px\]">
  //   <div className="w-20 h-20 bg-\[rgba(255,255,255,0.05)\] rounded-full flex items-center justify-center mb-6">
  //     <Icon size={32} className="text-\[var\(--text-muted\)\]" />
  //   </div>
  content = content.replace(/className="glass p-12 text-center animate-slide-up flex flex-col items-center justify-center min-h-\[400px\]"/g, 
    'className="glass p-10 text-center animate-slide-up flex flex-col items-center justify-center min-h-[400px]"');
  content = content.replace(/className="w-20 h-20 bg-\[var\(--hover-tonal\)\] rounded-full flex items-center justify-center mb-6"/g, 
    'className="w-[72px] h-[72px] bg-[var(--tile-bg)] rounded-full flex items-center justify-center mb-4"');
  content = content.replace(/size=\{32\} className="text-\[var\(--text-muted\)\]"/g, 
    'size={32} className="text-[var(--accent)]"');
  // description max-width
  content = content.replace(/className="text-text-muted mb-8 max-w-md"/g, 
    'className="text-text-muted mb-8 max-w-[420px] mx-auto mt-2"');

  // 4. TABLES
  // <div className="overflow-x-auto">
  //   <table className="w-full text-left border-collapse">
  //     <thead>
  //       <tr className="border-b border-[var(--glass-border)] text-sm text-text-muted">
  //         <th className="pb-3 font-medium">Metric</th>
  content = content.replace(/className="w-full text-left border-collapse"/g, 
    'className="w-full text-left border-collapse min-w-[600px]"');
  
  // Update header th
  content = content.replace(/<th className="pb-3 font-medium/g, '<th className="sticky top-0 bg-[var(--table-head-bg)] z-10 px-4 py-3.5 font-medium whitespace-nowrap');
  content = content.replace(/<td className="py-4/g, '<td className="px-4 py-3.5');
  
  // Table wrappers
  content = content.replace(/<div className="overflow-x-auto">/g, 
    '<div className="overflow-x-auto rounded-[20px] border border-[var(--glass-border)]">');
  content = content.replace(/<tr className="border-b border-\[var\(--glass-border\)\]/g, 
    '<tr className="border-b border-[var(--glass-border)] hover:bg-[var(--row-hover)] transition-colors');

  // Remove inner scroll from Data Preview in DatasetOverview
  if (basename === 'DatasetOverview.jsx') {
    content = content.replace(/<div className="overflow-x-auto max-h-\[500px\] overflow-y-auto">/g, 
      '<div className="overflow-x-auto rounded-[20px] border border-[var(--glass-border)]">');
  }

  // Preprocessing floating bar
  if (basename === 'Preprocessing.jsx') {
    content = content.replace(/<div className="fixed bottom-0 left-0 right-0 p-6 glass border-t border-\[var\(--glass-border\)\] z-40 lg:ml-\[260px\] flex justify-end gap-4">/g, 
      '<div className="sticky bottom-4 mx-auto max-w-[720px] p-4 glass-strong rounded-[24px] z-40 flex justify-between items-center shadow-[0_20px_40px_rgba(0,0,0,0.4)] mt-8">');
  }

  if(original !== content) {
    fs.writeFileSync(file, content);
    console.log("Updated", file);
  }
});
