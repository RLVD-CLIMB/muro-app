import sys, torch
from ultralytics import YOLO
S='/private/tmp/claude-501/s/968557883123/scratchpad'
nuevo, tag = sys.argv[1], sys.argv[2]
a = torch.load(f'{S}/autor.pt', map_location='cpu', weights_only=False)
b = torch.load(nuevo, map_location='cpu', weights_only=False)
import copy
sa = {k: v.clone() for k, v in a['model'].float().state_dict().items()}; sb = {k: v.clone() for k, v in b['model'].float().state_dict().items()}
for alpha in (0.25, 0.5, 0.75):
    m = copy.deepcopy(b['model']).float()
    m.load_state_dict({k: (1-alpha)*sa[k] + alpha*sb[k] if sa[k].dtype.is_floating_point else sb[k] for k in sb})
    ck = dict(b); ck['model'] = m.half(); ck['ema'] = None; ck['optimizer'] = None
    torch.save(ck, f'{S}/soup_{tag}_a{int(alpha*100)}.pt')
print('hecho')
