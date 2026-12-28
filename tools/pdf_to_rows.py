#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 Guitar Pro / MuseScore 导出的六线谱 PDF 转成「逐行 PNG」+「小节线坐标」，
结果可直接填进 FretLab 的「新建项目」表单。

用法：
    python tools/pdf_to_rows.py 谱.pdf 输出目录 [--bars 2] [--scale 2.6]

产出：
    输出目录/pages/page-N.png        整页高清图（可选，用于整页视图）
    输出目录/rows/row-NN.png        逐行谱图（宽度统一，行内小节线对齐）
    输出目录/map.json               每行的小节线像素位置等元数据

依赖： pypdfium2, Pillow     安装： pip install pypdfium2 pillow
"""
import os, sys, json, argparse

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("out")
    ap.add_argument("--bars", type=int, default=0, help="预期的每行小节数（0=自动检测）")
    ap.add_argument("--scale", type=float, default=2.6, help="PDF 渲染倍率")
    ap.add_argument("--roww", type=int, default=1399, help="行图宽度（px，页面坐标下）")
    ap.add_argument("--rowh", type=int, default=260, help="行图高度（px）")
    ap.add_argument("--x0", type=int, default=73, help="裁切起始 x（页面像素）")
    ap.add_argument("--firstline", type=int, default=90, help="第一根 TAB 线在行图内的 y")
    a = ap.parse_args()

    import pypdfium2 as pdfium
    from PIL import Image

    os.makedirs(os.path.join(a.out, "pages"), exist_ok=True)
    os.makedirs(os.path.join(a.out, "rows"), exist_ok=True)
    pdf = pdfium.PdfDocument(a.pdf)
    print("页数", len(pdf))

    page_imgs = []
    for i in range(len(pdf)):
        img = pdf[i].render(scale=a.scale).to_pil().convert("RGB")
        p = os.path.join(a.out, "pages", "page-%d.png" % (i+1))
        img.save(p); page_imgs.append(img)
        print(" 渲染", p, img.size)

    def hline_groups(im, thr):
        g = im.convert("L")
        bw = g.point(lambda x: 1 if x < 170 else 0)
        w, h = g.size
        ys = [y for y in range(h) if bw.crop((0,y,w,y+1)).histogram()[1] > thr*w]
        groups = []
        for y in ys:
            if groups and y - groups[-1][-1] <= 4: groups[-1].append(y)
            else: groups.append([y])
        return [x[0] for x in groups if len(x) <= 3]

    def systems(im, line_y):
        cl = []
        for y in line_y:
            if cl and y - cl[-1][-1] <= 25: cl[-1].append(y)
            else: cl.append([y])
        return [c for c in cl if len(c) >= 6]

    def barlines(im, y0, y1, x0, x1, thr=0.90):
        g = im.convert("L")
        bw = g.point(lambda x: 1 if x < 170 else 0)
        hh = y1 - y0
        xs = [x for x in range(x0, x1)
              if bw.crop((x, y0-4, x+1, y1+5)).histogram()[1] > thr*(hh+9)]
        grp = []
        for x in xs:
            if grp and x - grp[-1][-1] <= 5: grp[-1].append(x)
            else: grp.append([x])
        return [q[0] for q in grp]

    meta = []
    for pi, im in enumerate(page_imgs, 1):
        lines = []
        for thr in (0.5, 0.14):
            lines = hline_groups(im, thr)
            if systems(im, lines): break
        sysl = systems(im, lines)
        print("第", pi, "页检测到", len(sysl), "个谱行系统")
        for si, c in enumerate(sysl, 1):
            a0, b0 = c[0], c[-1]
            xs = barlines(im, a0, b0, a.x0, a.x0 + a.roww)
            # 去掉过密/过近的边界，补齐首尾
            keep = []
            for x in xs:
                if not keep or x - keep[-1] > 150: keep.append(x)
            if not keep or keep[0] - a.x0 > 60: keep.insert(0, a.x0)
            if a.x0 + a.roww - keep[-1] > 60: keep.append(a.x0 + a.roww)
            if a.bars and len(keep) != a.bars + 1:
                keep = [a.x0 + round(j*a.roww/a.bars) for j in range(a.bars+1)]
            y0 = max(0, a0 - a.firstline)
            crop = im.crop((a.x0, y0, a.x0 + a.roww, y0 + a.rowh))
            idx = len(meta) + 1
            fn = os.path.join(a.out, "rows", "row-%02d.png" % idx)
            crop.save(fn, optimize=True)
            L = [x - a.x0 for x in keep]
            L[0] = 0; L[-1] = a.roww
            meta.append({"i": idx, "page": pi, "sys": si, "bars": len(L)-1,
                         "lines": L, "y0": y0, "file": "rows/row-%02d.png" % idx})
            print("  行%02d  y=%d  小节线=%s" % (idx, a0, L))

    json.dump(meta, open(os.path.join(a.out, "map.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("\n=== 把下面内容逐行粘贴到「新建项目 → 每行小节线位置」===")
    for m in meta: print(",".join(map(str, m["lines"])))
    print("\n行图宽度(rowW)=%d 高度(rowH)=%d 总行=%d 总小节=%d" %
          (a.roww, a.rowh, len(meta), sum(m["bars"] for m in meta)))
    print("提示：若小节线检测不准，可用 --bars N 强制每行 N 小节，或手动改上面的坐标。")

if __name__ == "__main__":
    main()
