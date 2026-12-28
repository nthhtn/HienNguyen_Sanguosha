import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from assetlib.build import build
from assetlib.check import check
from assetlib.ops import crop_file
from assetlib.testutil import make_layout

REPO = Path(__file__).resolve().parents[2] / 'projects' / 'content'
CLI = Path(__file__).resolve().parent.parent / 'build-assets.py'


def marked_image(path: Path) -> Path:
    """10x10 white image with a red 4x5 square whose top-left corner is (2, 3)."""
    im = Image.new('RGB', (10, 10), (255, 255, 255))
    for x in range(2, 6):
        for y in range(3, 8):
            im.putpixel((x, y), (255, 0, 0))
    im.save(path, 'PNG')
    return path


class CropTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.src = marked_image(self.dir / 'card.png')

    def test_crop_cuts_the_box(self):
        dest = self.dir / 'out.jpg'
        crop_file(self.src, dest, [2, 3, 4, 5], 92)
        with Image.open(dest) as cut:
            self.assertEqual(cut.format, 'JPEG')
            self.assertEqual(cut.size, (4, 5))
            red, green, blue = cut.getpixel((2, 2))
            self.assertGreater(red, 200)
            self.assertLess(green, 80)

    def test_box_outside_the_image_fails_naming_the_card(self):
        with self.assertRaises(ValueError) as ctx:
            crop_file(self.src, self.dir / 'out.jpg', [8, 8, 5, 5], 92)
        self.assertIn('card.png', str(ctx.exception))

    def test_non_positive_size_fails_naming_the_card(self):
        for box in ([1, 1, 0, 3], [1, 1, 3, -2], [-1, 0, 3, 3]):
            with self.assertRaises(ValueError) as ctx:
                crop_file(self.src, self.dir / 'out.jpg', box, 92)
            self.assertIn('card.png', str(ctx.exception))

    def test_writes_webp_when_asked(self):
        dest = self.dir / 'out.webp'
        crop_file(self.src, dest, [2, 3, 4, 5], 85, ext='webp')
        with Image.open(dest) as cut:
            self.assertEqual((cut.format, cut.size), ('WEBP', (4, 5)))

    def test_scales_the_cut_down_to_max_width_keeping_the_aspect_ratio(self):
        big = self.dir / 'big.png'
        Image.new('RGB', (100, 80), (9, 9, 9)).save(big)
        crop_file(big, self.dir / 'out.webp', [0, 0, 100, 80], 85, ext='webp', max_width=50)
        with Image.open(self.dir / 'out.webp') as cut:
            self.assertEqual(cut.size, (50, 40))

    def test_never_scales_the_cut_up(self):
        crop_file(self.src, self.dir / 'out.webp', [2, 3, 4, 5], 85, ext='webp', max_width=50)
        with Image.open(self.dir / 'out.webp') as cut:
            self.assertEqual(cut.size, (4, 5))

    def test_lower_quality_makes_a_smaller_file(self):
        noisy = self.dir / 'noisy.png'
        im = Image.new('RGB', (64, 64))
        im.putdata([((x * 37) % 256, (x * 91) % 256, (x * 13) % 256) for x in range(64 * 64)])
        im.save(noisy)
        crop_file(noisy, self.dir / 'hi.jpg', [0, 0, 64, 64], 95)
        crop_file(noisy, self.dir / 'lo.jpg', [0, 0, 64, 64], 40)
        self.assertLess((self.dir / 'lo.jpg').stat().st_size, (self.dir / 'hi.jpg').stat().st_size)


class CropsThroughTheBuild(unittest.TestCase):
    RECIPES = {
        'playing-cards/full': {'op': 'copy', 'ext': 'jpg'},
        'playing-cards/cropped': {'op': 'crop', 'from': 'playing-cards/full', 'ext': 'jpg', 'quality': 90},
    }

    def make(self):
        layout = make_layout({}, self.RECIPES, {'tool/duel': [2, 3, 4, 5]})
        full = layout.src / 'playing-cards/full/tool'
        full.mkdir(parents=True)
        marked_image(full / 'duel.png').rename(full / 'duel.jpg')  # a PNG body is fine: Pillow reads by content
        return layout

    def test_build_cuts_the_crop_and_check_passes(self):
        layout = self.make()
        build(layout)
        with Image.open(layout.out / 'playing-cards/cropped/tool/duel.jpg') as cut:
            self.assertEqual(cut.size, (4, 5))
        self.assertEqual(check(layout), [])
        self.assertEqual(build(layout).built, 0)

    def run_cli(self, layout):
        return subprocess.run(
            [sys.executable, str(CLI), '--content', str(layout.content), 'build'],
            cwd=tempfile.gettempdir(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True,
        )

    def test_a_box_that_does_not_fit_fails_cleanly_naming_the_card(self):
        layout = self.make()
        layout.crops_file.write_text(json.dumps({'tool/duel': [2, 3, 40, 5]}))
        result = self.run_cli(layout)
        self.assertEqual(result.returncode, 1)
        self.assertIn('playing-cards/cropped/tool/duel.jpg', result.stdout)
        self.assertNotIn('Traceback', result.stdout)

    def test_an_unreadable_full_card_fails_cleanly_naming_the_card(self):
        layout = self.make()
        (layout.src / 'playing-cards/full/tool/duel.jpg').write_bytes(b'not an image')
        result = self.run_cli(layout)
        self.assertEqual(result.returncode, 1)
        self.assertIn('playing-cards/cropped/tool/duel.jpg', result.stdout)
        self.assertNotIn('Traceback', result.stdout)

    def test_a_webp_crop_with_max_width_builds_and_rebuilds_when_the_width_changes(self):
        recipes = {**self.RECIPES, 'playing-cards/cropped': {'op': 'crop', 'from': 'playing-cards/full', 'ext': 'webp', 'quality': 85, 'maxWidth': 2}}
        layout = make_layout({}, recipes, {'tool/duel': [2, 3, 4, 4]})
        full = layout.src / 'playing-cards/full/tool'
        full.mkdir(parents=True)
        marked_image(full / 'duel.png').rename(full / 'duel.jpg')
        build(layout)
        with Image.open(layout.out / 'playing-cards/cropped/tool/duel.webp') as cut:
            self.assertEqual((cut.format, cut.size), ('WEBP', (2, 2)))
        self.assertEqual(check(layout), [])
        layout.recipes_file.write_text(json.dumps({**recipes, 'playing-cards/cropped': {**recipes['playing-cards/cropped'], 'maxWidth': 3}}))
        self.assertEqual(build(layout).built, 1)
        with Image.open(layout.out / 'playing-cards/cropped/tool/duel.webp') as cut:
            self.assertEqual(cut.size, (3, 3))

    def test_changing_the_box_rebuilds_only_the_crop(self):
        layout = self.make()
        build(layout)
        layout.crops_file.write_text(json.dumps({'tool/duel': [2, 3, 3, 3]}))
        self.assertEqual(check(layout)[0].startswith('stale: playing-cards/cropped/tool/duel.jpg'), True)
        report = build(layout)
        self.assertEqual((report.built, report.skipped), (1, 1))

    def test_changing_the_quality_rebuilds_the_crop(self):
        layout = self.make()
        build(layout)
        layout.recipes_file.write_text(json.dumps({**self.RECIPES, 'playing-cards/cropped': {**self.RECIPES['playing-cards/cropped'], 'quality': 50}}))
        self.assertEqual(build(layout).built, 1)


class RepoCropData(unittest.TestCase):
    def test_crop_data_covers_every_full_card(self):
        full = REPO / 'assets-src/playing-cards/full'
        if not full.is_dir():
            self.skipTest('masters are not in assets-src yet')
        boxes = json.loads((REPO / 'asset-crops.json').read_text())
        cards = {p.relative_to(full).with_suffix('').as_posix(): p for p in full.rglob('*.jpg')}
        # A card with art of its own is cut from that, so its box is in that picture's pixels.
        art = REPO / 'assets-src/playing-cards/art'
        cards.update({p.relative_to(art).with_suffix('').as_posix(): p for p in art.rglob('*.jpg')})
        self.assertEqual(sorted(boxes), sorted(cards))
        self.assertEqual(len(boxes), 61)
        for card, (x, y, w, h) in boxes.items():
            with Image.open(cards[card]) as image:
                width, height = image.size
            self.assertTrue(w > 0 and h > 0 and x >= 0 and y >= 0 and x + w <= width and y + h <= height, card)


if __name__ == '__main__':
    unittest.main()


class CropsWithTheirOwnBoxFile(unittest.TestCase):
    RECIPES = {
        'generals/skins': {'op': 'copy'},
        'generals/faces': {'op': 'crop', 'from': 'generals/skins', 'boxes': 'faces.json', 'ext': 'webp', 'quality': 85},
    }

    def make(self, faces):
        # asset-crops.json holds card boxes that have nothing to do with this recipe.
        layout = make_layout({}, self.RECIPES, {'tool/duel': [2, 3, 4, 5]})
        skins = layout.src / 'generals/skins/wei'
        skins.mkdir(parents=True)
        marked_image(skins / 'caocao.png')
        (layout.src / 'generals/skins/skins.json').write_text('{}')
        (layout.content / 'faces.json').write_text(json.dumps(faces))
        return layout

    def test_reads_its_own_box_file_and_skips_files_that_are_not_images(self):
        layout = self.make({'wei/caocao': [2, 3, 4, 4]})
        build(layout)
        with Image.open(layout.out / 'generals/faces/wei/caocao.webp') as cut:
            self.assertEqual(cut.size, (4, 4))
        self.assertFalse((layout.out / 'generals/faces/skins.webp').exists())
        self.assertEqual(check(layout), [])

    def test_a_portrait_without_a_box_names_the_box_file(self):
        from assetlib.plan import PlanError, plan_outputs
        layout = self.make({})
        with self.assertRaises(PlanError) as ctx:
            plan_outputs(layout)
        self.assertIn('wei/caocao', str(ctx.exception))
        self.assertIn('faces.json', str(ctx.exception))

    def test_a_box_with_no_portrait_names_the_box_file(self):
        from assetlib.plan import PlanError, plan_outputs
        layout = self.make({'wei/caocao': [2, 3, 4, 4], 'wei/nobody': [0, 0, 2, 2]})
        with self.assertRaises(PlanError) as ctx:
            plan_outputs(layout)
        self.assertIn('wei/nobody', str(ctx.exception))
        self.assertIn('faces.json', str(ctx.exception))


class CropsFromSeparateArt(unittest.TestCase):
    """A card may have its art as a picture of its own; the crop is then cut from that, not from the full card."""
    RECIPES = {
        'playing-cards/art': {'op': 'master-only'},
        'playing-cards/full': {'op': 'copy'},
        'playing-cards/cropped': {'op': 'crop', 'from': 'playing-cards/full', 'art': 'playing-cards/art', 'ext': 'webp', 'quality': 85},
    }

    def make(self, art_name):
        layout = make_layout({}, self.RECIPES, {'tool/duel': [2, 3, 4, 5], 'tool/feast': [2, 3, 4, 5]})
        full = layout.src / 'playing-cards/full/tool'
        art = layout.src / 'playing-cards/art/tool'
        full.mkdir(parents=True)
        art.mkdir(parents=True)
        marked_image(full / 'duel.png')
        marked_image(full / 'feast.png')
        marked_image(art / art_name)
        return layout

    def test_cuts_a_card_from_its_own_art_and_the_others_from_the_full_card(self):
        from assetlib.plan import plan_outputs
        layout = self.make('feast.png')
        sources = {o.path: o.sources for o in plan_outputs(layout) if o.op == 'crop'}
        self.assertEqual(sources, {
            'playing-cards/cropped/tool/duel.webp': ('playing-cards/full/tool/duel.png',),
            'playing-cards/cropped/tool/feast.webp': ('playing-cards/art/tool/feast.png',),
        })
        build(layout)
        self.assertFalse((layout.out / 'playing-cards/art').exists())
        self.assertEqual(check(layout), [])

    def test_art_for_a_card_with_no_full_card_is_refused(self):
        from assetlib.plan import PlanError, plan_outputs
        with self.assertRaises(PlanError) as ctx:
            plan_outputs(self.make('nobody.png'))
        self.assertIn('tool/nobody', str(ctx.exception))
