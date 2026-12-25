# Склейка кадров в один лист: python3 tools/sheet.py <папка> [колонок]
import glob, sys
from PIL import Image
d, n = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 3
fs = sorted(glob.glob(f'{d}/t*.png'))
w = 1920 // n; h = w * 5 // 8
sheet = Image.new('RGB', (w * n, -(-len(fs) // n) * h))
for i, f in enumerate(fs): sheet.paste(Image.open(f).resize((w, h)), ((i % n) * w, (i // n) * h))
sheet.save(f'{d}/m.png'); print(len(fs))
