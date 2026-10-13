import os
import glob
import re

def update_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()

    # Legacy class replacements
    replacements = {
        'bg-white': 'glass',
        'bg-gray-50': 'glass-subtle',
        'bg-gray-100': 'glass-subtle',
        'bg-gray-800': 'glass',
        'bg-gray-900': 'glass-strong',
        'shadow-md': '',
        'shadow-lg': '',
        'shadow-sm': '',
        'rounded-lg': 'rounded-xl',
        'rounded-md': 'rounded-lg',
        'text-gray-900': 'text-text',
        'text-gray-800': 'text-text',
        'text-gray-700': 'text-text-muted',
        'text-gray-600': 'text-text-muted',
        'text-gray-500': 'text-text-muted',
        'text-gray-400': 'text-text-muted',
        'border-gray-200': 'border-[var(--glass-border)]',
        'border-gray-300': 'border-[var(--glass-border)]',
        'border-gray-700': 'border-[var(--glass-border)]',
        'border-gray-800': 'border-[var(--glass-border)]',
        'hover:bg-gray-50': 'hover:bg-[var(--hover-tonal)]',
        'hover:bg-gray-100': 'hover:bg-[var(--hover-tonal)]',
        'hover:bg-gray-800': 'hover:bg-[var(--hover-tonal)]',
        'ring-gray-300': 'ring-[var(--glass-border)]',
        'focus:ring-blue-500': 'focus:ring-[var(--accent)]',
        'focus:border-blue-500': 'focus:border-[var(--accent)]',
    }

    new_content = content
    for old, new in replacements.items():
        new_content = new_content.replace(old, new)
        
    # Replace some specific legacy card structures
    # like className="bg-white rounded-lg shadow-sm border border-gray-200 p-6"
    # we can use regex for this
    new_content = re.sub(r'bg-white\s+rounded-[a-z]+\s+shadow-[a-z]+\s+border\s+border-gray-\d+', 'glass', new_content)
    
    # Custom tweaks for LIME
    if 'LIMEAnalysis' in filepath:
        new_content = re.sub(r'return \(.*?\);', '''return (
    <div className="glass-panel p-8 text-center max-w-2xl mx-auto mt-12 animate-fade-in">
      <div className="w-16 h-16 rounded-full bg-[rgba(245,158,11,0.15)] text-warning flex items-center justify-center mx-auto mb-4">
        <Search size={32} />
      </div>
      <h2 className="text-2xl font-bold mb-4">LIME Analysis Coming Soon</h2>
      <p className="text-text-muted mb-6">Local Interpretable Model-Agnostic Explanations (LIME) is currently unavailable in this baseline build. It will be integrated natively in the next release.</p>
    </div>
  );''', new_content, flags=re.DOTALL)

    if new_content != content:
        with open(filepath, 'w') as f:
            f.write(new_content)
        print(f"Updated {filepath}")

for f in glob.glob('frontend/src/pages/*.jsx'):
    update_file(f)
