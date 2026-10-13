import glob

def fix(path):
    with open(path, 'r') as f:
        content = f.read()

    # Fix border-border-glass -> border-[var(--glass-border)]
    content = content.replace('border-border-glass', 'border-[var(--glass-border)]')
    content = content.replace('bg-surface-glass', 'bg-[var(--surface-glass)]')
    content = content.replace('text-text-text-muted', 'text-text-muted')

    with open(path, 'w') as f:
        f.write(content)

for f in glob.glob('frontend/src/pages/*.jsx'):
    fix(f)
