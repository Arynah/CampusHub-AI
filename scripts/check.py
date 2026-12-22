"""Offline scaffold checks. Does not start the app or access a database."""
import json, re
from pathlib import Path
root = Path(__file__).resolve().parents[1]
def read(name):
    return (root / name).read_text(encoding='utf-8-sig')
for name in ['.github/workflows/ci.yml','.github/ISSUE_TEMPLATE/task.md',
             '.github/ISSUE_TEMPLATE/bug.md','.github/pull_request_template.md','backend/src/services/task.service.js','frontend/src/views/TaskDetail.vue',
             'harmony/entry/src/main/ets/pages/Index.ets','AGENTS.md','docs/management/GIT.md','docs/ENVIRONMENT.md']:
    if not (root/name).is_file(): raise SystemExit('Missing '+name)
protocol = read('shared/contracts/v1/README.md')
if json.loads(protocol.split('```json')[1].split('```')[0]) != json.loads(read('shared/examples/draft.json')):
    raise SystemExit('Draft fixture differs from contract')
tests = re.findall(r'^\| (T\d+) ',read('docs/management/ACCEPTANCE.md'),re.M)
if tests != ['T%02d'%i for i in range(1,9)]: raise SystemExit('Check acceptance IDs')
for name in ['README.md','AGENTS.md','harmony/README.md','docs/PROJECT.md','docs/ARCHITECTURE.md',
             'docs/management/A.md','docs/management/B.md','shared/schemas/README.md','shared/events/README.md']:
    for link in re.findall(r'\]\(([^)]+)\)',read(name)):
        if '://' not in link and not ((root/name).parent/link.split('#')[0]).exists():
            raise SystemExit(f'{name} broken link: {link}')
print('OK: scaffold, links, v1 sample, T01-T08')
