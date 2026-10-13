import os
import glob
import re

def main():
    src_dir = '/Users/pawan/Desktop/Xplain /frontend/src'
    files = glob.glob(f"{src_dir}/**/*.jsx", recursive=True)
    
    for file in files:
        with open(file, 'r') as f:
            content = f.read()
            
        new_content = content.replace('btn-secondary', 'btn-tonal')
        new_content = new_content.replace('badge-success', 'badge-completed')
        new_content = new_content.replace('badge-warning', 'badge-active')
        # Handle draft if any
        new_content = new_content.replace("auditState.status === 'in_progress' ? 'badge-active'", "auditState.status === 'in_progress' ? 'badge-active'")
        
        if new_content != content:
            with open(file, 'w') as f:
                f.write(new_content)
            print(f"Updated {file}")

if __name__ == '__main__':
    main()
