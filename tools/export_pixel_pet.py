"""Export the released Molly atlas as transparent website stills and GIFs."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ATLAS = Path('D:/MollyPaw Agent/assets/pet/molly-v2/spritesheet.png')
sheet = Image.open(ATLAS).convert('RGBA')
out = ROOT / 'assets' / 'pet'
for name, row, count in [('idle', 0, 6), ('work', 7, 6), ('cry', 5, 8)]:
    frames = [sheet.crop((i * 192, row * 208, (i + 1) * 192, (row + 1) * 208)) for i in range(count)]
    frames[0].save(out / f'{name}.png')
    indexed = []
    for frame in frames:
        rgb = frame.convert('RGB').quantize(colors=255)
        palette = rgb.getpalette()
        rgb.putpalette(palette[:765] + [255, 0, 255])
        transparent = frame.getchannel('A').point(lambda a: 255 if a < 128 else 0)
        rgb.paste(255, mask=transparent)
        rgb.info['transparency'] = 255
        indexed.append(rgb)
    durations = [900, 180, 110, 120, 600, 250] if name == 'idle' else [160] * count
    indexed[0].save(out / f'{name}.gif', save_all=True, append_images=indexed[1:], duration=durations, loop=0, disposal=2, transparency=255, optimize=False)
sheet.crop((384, 0, 576, 208)).save(out / 'sleep.png')
print('Exported released Molly frames with nearest-neighbor pixel geometry')
