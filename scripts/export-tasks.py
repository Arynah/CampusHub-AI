"""Export either role's full assignment without external Markdown dependencies."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
out = root / 'artifacts'
out.mkdir(exist_ok=True)
for role in 'AB':
    task = (root / f'docs/management/{role}.md').read_text(encoding='utf8')
    task = task.split('## 三、共享交接要求')[0]
    task = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1', task)
    parts = [task]
    for name in ['AGENTS.md','docs/ENVIRONMENT.md','shared/contracts/v1/README.md','docs/management/ACCEPTANCE.md']:
        parts.append((root / name).read_text(encoding='utf8'))
    path = out / f'CampusHub-{role}.md'
    path.write_text('\n\n'.join(parts), encoding='utf8')
    print(path.name)
