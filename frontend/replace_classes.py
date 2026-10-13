import os
import re

dir_path = 'src/pages'
replacements = {
    'glass-card': 'glass p-6',
    'glass-panel': 'glass p-4',
    'glass-input': 'w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all',
    'glass-select': 'w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all appearance-none',
    'status-badge': 'badge',
    'status-healthy': 'badge-success',
    'status-warning': 'badge-warning',
    'status-danger': 'badge-danger',
    'status-neutral': 'badge-neutral',
    'page-title': 'text-3xl font-bold tracking-tight mb-2 text-transparent bg-clip-text',
    'page-description': 'text-text-muted',
    'text-secondary': 'text-text-muted',
    'text-primary': 'text-text',
    'text-muted': 'text-text-muted',
    'mb-xs': 'mb-2',
    'mb-sm': 'mb-4',
    'mb-md': 'mb-6',
    'mb-lg': 'mb-8',
    'mb-xl': 'mb-12',
    'mt-xs': 'mt-2',
    'mt-sm': 'mt-4',
    'mt-md': 'mt-6',
    'mt-lg': 'mt-8',
    'gap-xs': 'gap-2',
    'gap-sm': 'gap-4',
    'gap-md': 'gap-6',
    'gap-lg': 'gap-8',
    'gap-xl': 'gap-12',
    'p-sm': 'p-4',
    'p-md': 'p-6',
    'p-lg': 'p-8',
    'animate-fade-up': 'animate-slide-up',
    'animate-fade-in': 'animate-fade-in',
    'animate-delay-1': 'stagger-1',
    'animate-delay-2': 'stagger-2',
    'animate-delay-3': 'stagger-3',
    'glass-table': 'w-full text-left border-collapse',
    'var(--spacing-xs)': '0.5rem',
    'var(--spacing-sm)': '1rem',
    'var(--spacing-md)': '1.5rem',
    'var(--spacing-lg)': '2rem',
    'var(--spacing-xl)': '3rem',
    'var(--radius-md)': '12px',
    'var(--radius-lg)': '16px',
    'var(--glass-bg)': 'var(--surface-glass)',
    'var(--glass-border)': 'var(--border-glass)',
    'var(--primary)': 'var(--accent)',
    'var(--success-bg)': 'rgba(52, 211, 153, 0.1)',
}

def replace_in_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()
    
    # We replace longer strings first to avoid partial replacements
    for old, new in sorted(replacements.items(), key=lambda x: len(x[0]), reverse=True):
        content = content.replace(old, new)
        
    # specific fix for background-image on page-title
    content = content.replace('style={{ fontSize: \'1.8rem\', marginBottom: \'var(--spacing-xs)\' }}', 'style={{ backgroundImage: \'var(--accent-gradient)\' }}')
    content = content.replace('style={{ fontSize: \'1.5rem\', marginBottom: \'var(--spacing-sm)\' }}', 'style={{ backgroundImage: \'var(--accent-gradient)\' }}')
    
    with open(filepath, 'w') as f:
        f.write(content)

for root, _, files in os.walk(dir_path):
    for file in files:
        if file.endswith('.jsx'):
            replace_in_file(os.path.join(root, file))

print("Replacement complete.")
