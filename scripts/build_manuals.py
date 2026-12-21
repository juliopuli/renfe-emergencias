#!/usr/bin/env python3
"""
Generador oficial de los 3 Manuales PDF ilustrados (Operador, Gestor y Admin)
para la app Renfe - CRE (Unidad de Emergencias).

Lee automáticamente APP_VERSION de config.js y genera en la raíz del proyecto:
  - Manual_Operador_v<X.Y.Z>.pdf
  - Manual_Gestor_v<X.Y.Z>.pdf
  - Manual_Admin_v<X.Y.Z>.pdf
"""

import math
import os
import re
import glob
import cairo
from qr_encoder import encode_qr

APP_INSTALL_URL = 'https://juliopuli.github.io/renfe-emergencias/?instalar=1'

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS_DIR = os.path.join(os.path.dirname(__file__), 'screenshots')

# A4 dimensions in points (72 dpi)
PAGE_W = 595.28
PAGE_H = 841.89

# Corporate Palette
PURPLE = (0.439, 0.0, 0.357)       # #70005B Renfe
PURPLE_LIGHT = (0.992, 0.949, 0.980)
RED = (0.890, 0.024, 0.075)        # #E30613 Cruz Roja
RED_SOFT = (0.996, 0.949, 0.949)
DARK = (0.067, 0.094, 0.153)       # #111827
MUTED = (0.357, 0.392, 0.459)      # #5B6475
BORDER = (0.886, 0.910, 0.941)     # #E2E8F0
BG_LIGHT = (0.965, 0.973, 0.984)
GREEN = (0.020, 0.588, 0.412)      # #059669
GREEN_BG = (0.925, 0.992, 0.961)
AMBER = (0.706, 0.325, 0.035)
AMBER_BG = (1.0, 0.984, 0.922)
WHITE = (1.0, 1.0, 1.0)


def read_app_version():
    cfg_path = os.path.join(ROOT, 'config.js')
    with open(cfg_path, 'r', encoding='utf-8') as f:
        m = re.search(r"APP_VERSION\s*=\s*'([^']+)'", f.read())
    return m.group(1) if m else '1.0.0'


def rounded_rect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def wrap_text(ctx, text, max_w):
    words = text.split()
    lines = []
    cur = ''
    for w in words:
        cand = (cur + ' ' + w).strip()
        if ctx.text_extents(cand).width <= max_w:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_wrapped(ctx, text, x, y, max_w, line_h, color=DARK, size=9.8, bold=False):
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL,
                         cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(size)
    ctx.set_source_rgb(*color)
    lines = wrap_text(ctx, text, max_w)
    cy = y
    for line in lines:
        ctx.move_to(x, cy)
        ctx.show_text(line)
        cy += line_h
    return cy


def draw_header_footer(ctx, role_title, page_num, total_pages, version):
    # Top purple band
    ctx.set_source_rgb(*PURPLE)
    ctx.rectangle(0, 0, PAGE_W, 64)
    ctx.fill()

    # Thin Cruz Roja red accent stripe under header
    ctx.set_source_rgb(*RED)
    ctx.rectangle(0, 64, PAGE_W, 3.5)
    ctx.fill()

    # Mini diagonal icon
    icon_x, icon_y, icon_s = 32, 14, 36
    ctx.save()
    rounded_rect(ctx, icon_x, icon_y, icon_s, icon_s, 6)
    ctx.clip()
    ctx.set_source_rgb(0.54, 0.0, 0.42)
    ctx.move_to(icon_x, icon_y)
    ctx.line_to(icon_x + icon_s, icon_y)
    ctx.line_to(icon_x, icon_y + icon_s)
    ctx.close_path()
    ctx.fill()
    ctx.set_source_rgb(*WHITE)
    ctx.move_to(icon_x + icon_s, icon_y)
    ctx.line_to(icon_x + icon_s, icon_y + icon_s)
    ctx.line_to(icon_x, icon_y + icon_s)
    ctx.close_path()
    ctx.fill()
    # Red cross
    cx, cy = icon_x + icon_s * 0.69, icon_y + icon_s * 0.69
    ctx.set_source_rgb(*RED)
    ctx.rectangle(cx - 2.2, cy - 6.5, 4.4, 13)
    ctx.rectangle(cx - 6.5, cy - 2.2, 13, 4.4)
    ctx.fill()
    ctx.restore()

    # Header titles
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(14.5)
    ctx.set_source_rgb(*WHITE)
    ctx.move_to(78, 32)
    ctx.show_text(f'Convenio Renfe · Unidad de Emergencias')

    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(10.0)
    ctx.set_source_rgba(1, 1, 1, 0.88)
    ctx.move_to(78, 49)
    ctx.show_text(role_title)

    # Version pill top-right
    pill_txt = f'v{version}'
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(9.5)
    tw = ctx.text_extents(pill_txt).width
    pw = tw + 18
    px = PAGE_W - 32 - pw
    rounded_rect(ctx, px, 20, pw, 22, 11)
    ctx.set_source_rgba(1, 1, 1, 0.2)
    ctx.fill()
    ctx.set_source_rgb(*WHITE)
    ctx.move_to(px + 9, 34.5)
    ctx.show_text(pill_txt)

    # Footer
    ctx.set_source_rgb(*BORDER)
    ctx.set_line_width(0.8)
    ctx.move_to(32, PAGE_H - 36)
    ctx.line_to(PAGE_W - 32, PAGE_H - 36)
    ctx.stroke()

    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(8.3)
    ctx.set_source_rgb(*MUTED)
    prefix = 'App Renfe - CRE  ·  '
    ctx.move_to(32, PAGE_H - 20)
    ctx.show_text(prefix)
    ux = 32 + ctx.text_extents(prefix).x_advance

    footer_url = 'https://juliopuli.github.io/renfe-emergencias/'
    ctx.tag_begin(cairo.TAG_LINK, f"uri='{footer_url}'")
    ctx.set_source_rgb(*PURPLE)
    ctx.move_to(ux, PAGE_H - 20)
    ctx.show_text(footer_url)
    uw = ctx.text_extents(footer_url).x_advance
    ctx.set_line_width(0.6)
    ctx.move_to(ux, PAGE_H - 18.2)
    ctx.line_to(ux + uw, PAGE_H - 18.2)
    ctx.stroke()
    ctx.tag_end(cairo.TAG_LINK)

    ctx.set_source_rgb(*MUTED)
    ctx.move_to(ux + uw, PAGE_H - 20)
    ctx.show_text(f'  ·  Versión {version}')

    pg_txt = f'Página {page_num} de {total_pages}'
    pg_w = ctx.text_extents(pg_txt).width
    ctx.move_to(PAGE_W - 32 - pg_w, PAGE_H - 20)
    ctx.show_text(pg_txt)


def draw_section_banner(ctx, title, subtitle, y=84):
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(15.0)
    ctx.set_source_rgb(*PURPLE)
    ctx.move_to(32, y + 14)
    ctx.show_text(title)

    end_y = draw_wrapped(ctx, subtitle, 32, y + 30, PAGE_W - 64, 12.5, color=MUTED, size=9.4, bold=False)
    return max(y + 44, end_y + 4)


def draw_phone_screenshot(ctx, img_filename, x, y, target_w):
    img_path = os.path.join(SHOTS_DIR, img_filename)
    surf = cairo.ImageSurface.create_from_png(img_path)
    iw, ih = surf.get_width(), surf.get_height()
    scale = target_w / iw
    target_h = ih * scale

    # Soft shadow
    rounded_rect(ctx, x + 3, y + 5, target_w, target_h, 16)
    ctx.set_source_rgba(0.06, 0.09, 0.16, 0.14)
    ctx.fill()

    # Phone frame border
    pad = 4
    rounded_rect(ctx, x - pad, y - pad, target_w + pad * 2, target_h + pad * 2, 18)
    ctx.set_source_rgb(0.12, 0.16, 0.23)
    ctx.fill()

    # Clipped screenshot
    ctx.save()
    rounded_rect(ctx, x, y, target_w, target_h, 14)
    ctx.clip()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.set_source_surface(surf, 0, 0)
    ctx.paint()
    ctx.restore()

    return target_w, target_h


def draw_arrow(ctx, x1, y1, x2, y2, color=RED):
    # Subtle white halo behind line for contrast over any UI background
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_source_rgba(1, 1, 1, 0.9)
    ctx.set_line_width(4.2)
    ctx.move_to(x1, y1)
    ctx.line_to(x2, y2)
    ctx.stroke()

    ctx.set_source_rgb(*color)
    ctx.set_line_width(2.0)
    ctx.move_to(x1, y1)
    ctx.line_to(x2, y2)
    ctx.stroke()

    # Arrowhead at (x2, y2)
    angle = math.atan2(y2 - y1, x2 - x1)
    head_len = 8.5
    head_ang = math.pi / 6.5
    ctx.move_to(x2, y2)
    ctx.line_to(x2 - head_len * math.cos(angle - head_ang),
                y2 - head_len * math.sin(angle - head_ang))
    ctx.line_to(x2 - head_len * math.cos(angle + head_ang),
                y2 - head_len * math.sin(angle + head_ang))
    ctx.close_path()
    ctx.fill()

    # Small target dot
    ctx.arc(x2, y2, 3.0, 0, 2 * math.pi)
    ctx.fill()


def draw_badge(ctx, cx, cy, num, color=RED):
    ctx.set_source_rgb(*WHITE)
    ctx.arc(cx, cy, 11.5, 0, 2 * math.pi)
    ctx.fill()
    ctx.set_source_rgb(*color)
    ctx.arc(cx, cy, 10.0, 0, 2 * math.pi)
    ctx.fill()
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(10.0)
    ctx.set_source_rgb(*WHITE)
    s = str(num)
    ext = ctx.text_extents(s)
    ctx.move_to(cx - ext.width / 2 - ext.x_bearing, cy + ext.height / 2)
    ctx.show_text(s)


def draw_callout_panel(ctx, phone_x, phone_y, phone_w, phone_h, callouts, panel_x, panel_w):
    """
    callouts: list of dicts:
      { num, tx, ty, title, desc, color (optional) }
    tx, ty are normalized 0..1 coordinates inside the phone screenshot.
    """
    cy = phone_y + 4
    for c in callouts:
        col = c.get('color', RED)
        card_x = panel_x
        card_w = panel_w

        # Measure height
        ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(10.0)
        title_lines = wrap_text(ctx, c['title'], card_w - 38)
        ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(9.0)
        desc_lines = wrap_text(ctx, c['desc'], card_w - 38)

        card_h = max(44, 14 + len(title_lines) * 13 + len(desc_lines) * 12 + 8)

        # Card background
        rounded_rect(ctx, card_x, cy, card_w, card_h, 9)
        ctx.set_source_rgb(*BG_LIGHT)
        ctx.fill()
        rounded_rect(ctx, card_x, cy, card_w, card_h, 9)
        ctx.set_source_rgb(*BORDER)
        ctx.set_line_width(1.0)
        ctx.stroke()

        # Badge inside left edge of card
        badge_x = card_x + 16
        badge_y = cy + 18
        draw_badge(ctx, badge_x, badge_y, c['num'], color=col)

        # Text
        ty_next = draw_wrapped(ctx, c['title'], card_x + 32, cy + 18, card_w - 40, 13, color=DARK, size=10.0, bold=True)
        draw_wrapped(ctx, c['desc'], card_x + 32, ty_next + 1, card_w - 40, 12, color=MUTED, size=8.9, bold=False)

        # Arrow from card left edge to target point inside phone
        target_px = phone_x + c['tx'] * phone_w
        target_py = phone_y + c['ty'] * phone_h
        draw_arrow(ctx, card_x - 2, badge_y, target_px, target_py, color=col)

        cy += card_h + 10
    return cy


def draw_tip_box(ctx, x, y, w, title, body, bg=GREEN_BG, border_col=GREEN, title_col=GREEN):
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(9.5)
    t_lines = wrap_text(ctx, title, w - 24)
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(8.8)
    b_lines = wrap_text(ctx, body, w - 24)
    h = 14 + len(t_lines) * 13 + 3 + len(b_lines) * 12 + 8

    rounded_rect(ctx, x, y, w, h, 10)
    ctx.set_source_rgb(*bg)
    ctx.fill()
    rounded_rect(ctx, x, y, w, h, 10)
    ctx.set_source_rgb(*border_col)
    ctx.set_line_width(1.2)
    ctx.stroke()

    ty_end = draw_wrapped(ctx, title, x + 12, y + 17, w - 24, 13, color=title_col, size=9.5, bold=True)
    draw_wrapped(ctx, body, x + 12, ty_end + 3, w - 24, 12, color=DARK, size=8.8, bold=False)
    return y + h


def draw_qr_card(ctx, x, y, w, qr_size=82):
    """Dibuja una tarjeta con el código QR vectorial de acceso e instalación rápida."""
    grid = encode_qr(APP_INSTALL_URL)
    n = len(grid)
    quiet = 3
    total_mods = n + quiet * 2
    mod_px = qr_size / total_mods

    h = max(qr_size + 18, 98)

    rounded_rect(ctx, x, y, w, h, 10)
    ctx.set_source_rgb(*PURPLE_LIGHT)
    ctx.fill()
    rounded_rect(ctx, x, y, w, h, 10)
    ctx.set_source_rgb(*PURPLE)
    ctx.set_line_width(1.3)
    ctx.stroke()

    # White QR box (también pinchable en el PDF)
    qx = x + 10
    qy = y + (h - qr_size) / 2
    ctx.tag_begin(cairo.TAG_LINK, f"uri='{APP_INSTALL_URL}'")
    rounded_rect(ctx, qx - 2, qy - 2, qr_size + 4, qr_size + 4, 6)
    ctx.set_source_rgb(*WHITE)
    ctx.fill()

    ctx.set_source_rgb(*DARK)
    for r in range(n):
        for c in range(n):
            if grid[r][c]:
                ctx.rectangle(qx + (c + quiet) * mod_px, qy + (r + quiet) * mod_px,
                              mod_px + 0.15, mod_px + 0.15)
    ctx.fill()
    ctx.tag_end(cairo.TAG_LINK)

    # Text to the right of QR
    tx = qx + qr_size + 12
    tw = (x + w - 10) - tx
    cy = draw_wrapped(ctx, 'Escanea o pulsa para abrir «Renfe - CRE»', tx, y + 19, tw, 12.2,
                      color=PURPLE, size=9.2, bold=True)
    cy = draw_wrapped(ctx, 'Escanea el QR o pincha en el enlace para abrir la app e instalarla en tu pantalla de inicio:',
                      tx, cy + 1, tw, 10.8, color=DARK, size=8.1, bold=False)

    # URL pinchable (link PDF real) con subrayado
    display_url = APP_INSTALL_URL if w >= 350 else 'juliopuli.github.io/renfe-emergencias'
    ctx.select_font_face('Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(7.7 if w < 350 else 8.4)
    ctx.set_source_rgb(0.05, 0.35, 0.78)
    url_y = cy + 4
    ctx.tag_begin(cairo.TAG_LINK, f"uri='{APP_INSTALL_URL}'")
    ctx.move_to(tx, url_y)
    ctx.show_text(display_url)
    url_w = ctx.text_extents(display_url).x_advance
    ctx.set_line_width(0.7)
    ctx.move_to(tx, url_y + 1.8)
    ctx.line_to(tx + url_w, url_y + 1.8)
    ctx.stroke()
    ctx.tag_end(cairo.TAG_LINK)
    return y + h


def build_single_phone_page(ctx, role_title, page_num, total_pages, version,
                            sec_title, sec_sub, img_name, callouts, tip=None, show_qr=False):
    draw_header_footer(ctx, role_title, page_num, total_pages, version)
    top_y = draw_section_banner(ctx, sec_title, sec_sub, y=80)

    phone_x = 34
    phone_y = top_y + 6
    phone_w = 236
    pw, ph = draw_phone_screenshot(ctx, img_name, phone_x, phone_y, phone_w)

    panel_x = phone_x + pw + 26
    panel_w = PAGE_W - 32 - panel_x
    end_y = draw_callout_panel(ctx, phone_x, phone_y, pw, ph, callouts, panel_x, panel_w)

    if tip:
        if end_y + 85 <= PAGE_H - 44:
            end_y = draw_tip_box(ctx, panel_x, end_y + 4, panel_w, tip['title'], tip['body'],
                                 bg=tip.get('bg', GREEN_BG), border_col=tip.get('border', GREEN),
                                 title_col=tip.get('color', GREEN))
        else:
            draw_tip_box(ctx, 32, phone_y + ph + 16, PAGE_W - 64, tip['title'], tip['body'],
                         bg=tip.get('bg', GREEN_BG), border_col=tip.get('border', GREEN),
                         title_col=tip.get('color', GREEN))

    if show_qr:
        qr_y = max(end_y + 10, phone_y + ph - 104)
        if qr_y + 104 <= PAGE_H - 44:
            draw_qr_card(ctx, panel_x, qr_y, panel_w, qr_size=82)
        else:
            draw_qr_card(ctx, 32, phone_y + ph + 14, PAGE_W - 64, qr_size=80)


def build_operator_manual(version):
    out_path = os.path.join(ROOT, f'Manual_Operador_v{version}.pdf')
    surf = cairo.PDFSurface(out_path, PAGE_W, PAGE_H)
    ctx = cairo.Context(surf)
    role_title = 'Manual de Usuario · Perfil OPERADOR'
    total = 3

    # PAGE 1: Welcome & Name
    build_single_phone_page(
        ctx, role_title, 1, total, version,
        '1. Inicio e identificación del Operador',
        'Cómo abrir la app, instalarla en el móvil e identificarte antes de empezar el reparto.',
        '01_welcome.png',
        [
            {
                'num': 1, 'tx': 0.86, 'ty': 0.055, 'color': PURPLE,
                'title': 'Botón Gestor (solo responsables)',
                'desc': 'Si eres operador no necesitas pulsar aquí. Este acceso es únicamente para Gestores, Admins y SuperAdmins.'
            },
            {
                'num': 2, 'tx': 0.50, 'ty': 0.18, 'color': RED,
                'title': 'App oficial Convenio Renfe – Cruz Roja',
                'desc': 'Comprueba en la parte inferior de la tarjeta la versión actual instalada (v' + version + ').'
            },
            {
                'num': 3, 'tx': 0.50, 'ty': 0.39, 'color': RED,
                'title': 'Escribe tu nombre',
                'desc': 'Introduce tu nombre y apellidos (quedará recordado en tu móvil y aparecerá automáticamente en el Bloque 2 del informe final).'
            },
            {
                'num': 4, 'tx': 0.50, 'ty': 0.47, 'color': GREEN,
                'title': 'Pulsa «Continuar al PIN»',
                'desc': 'Pasarás a la pantalla para introducir el PIN de 4 dígitos de la intervención.'
            },
        ],
        tip={
            'title': 'Instalar en pantalla de inicio (iPhone / Android)',
            'body': 'Abre https://juliopuli.github.io/renfe-emergencias/ en Safari (iPhone) o Chrome (Android), pulsa Compartir / Menú y elige «Añadir a pantalla de inicio». Se guardará con el icono diagonal Renfe-Cruz Roja y el nombre «Renfe - CRE».',
            'bg': PURPLE_LIGHT, 'border': PURPLE, 'color': PURPLE
        }
    )
    ctx.show_page()

    # PAGE 2: PIN Entry & Offline behavior
    build_single_phone_page(
        ctx, role_title, 2, total, version,
        '2. Introducir el PIN de la intervención',
        'Todos los operadores que metan el mismo PIN suman sus entregas a la misma intervención.',
        '02_operator_pin.png',
        [
            {
                'num': 1, 'tx': 0.16, 'ty': 0.045, 'color': PURPLE,
                'title': 'Cambiar de nombre',
                'desc': 'Si otra persona va a usar este teléfono, pulsa «← Nombre» para cambiar el operador identificado.'
            },
            {
                'num': 2, 'tx': 0.50, 'ty': 0.27, 'color': RED,
                'title': 'PIN de 4 dígitos',
                'desc': 'Introduce aquí el código de 4 números que te ha facilitado el gestor de la emergencia.'
            },
            {
                'num': 3, 'tx': 0.50, 'ty': 0.50, 'color': RED,
                'title': 'Teclado numérico táctil',
                'desc': 'Pulsa los números directamente en pantalla. Usa «C» para borrar todo o «⌫» para borrar el último dígito.'
            },
            {
                'num': 4, 'tx': 0.50, 'ty': 0.69, 'color': GREEN,
                'title': 'Entrar en intervención',
                'desc': 'Al completar los 4 dígitos se activa este botón para abrir la pantalla rápida de reparto.'
            },
        ],
        tip={
            'title': '¿Y si no hay cobertura en la vía?',
            'body': 'Puedes meter el PIN y trabajar igual sin cobertura: todas las entregas se guardan en tu móvil y se suben solas al recuperar señal. Si al recuperar red el PIN resultara erróneo, la app te avisará («Contacte con un gestor»), mostrará todas tus entregas y te permitirá introducir el PIN correcto sin perder nada.',
            'bg': AMBER_BG, 'border': AMBER, 'color': AMBER
        }
    )
    ctx.show_page()

    # PAGE 3: Distribution Screen (ordered top-to-bottom so arrows never cross)
    build_single_phone_page(
        ctx, role_title, 3, total, version,
        '3. Reparto rápido en el tren',
        'Pantalla sin scroll diseñada para registrar cada entrega en menos de 3 segundos.',
        '03_operator_dist.png',
        [
            {
                'num': 1, 'tx': 0.90, 'ty': 0.04, 'color': PURPLE,
                'title': 'Botón «Salir» y barra superior',
                'desc': 'Arriba ves el PIN activo, el estado de red («En línea» o «Sin red»), tu contador personal y el botón «Salir» para terminar.'
            },
            {
                'num': 2, 'tx': 0.72, 'ty': 0.17, 'color': RED,
                'title': 'Paso 1: Persona atendida (elige 1)',
                'desc': 'Toca Hombre, Mujer, Niño o Niña. La tarjeta seleccionada se ilumina y muestra un check.'
            },
            {
                'num': 3, 'tx': 0.72, 'ty': 0.39, 'color': RED,
                'title': 'Paso 2: Productos (marca 1 o varios)',
                'desc': 'Marca todo lo entregado a esa persona: Agua, Barrita energética, Manta, Toallitas refrescantes y Manta térmica.'
            },
            {
                'num': 4, 'tx': 0.50, 'ty': 0.535, 'color': AMBER,
                'title': 'Manta térmica destacada',
                'desc': 'Aparece en tono dorado a ancho completo para diferenciarla al instante de la Manta normal.'
            },
            {
                'num': 5, 'tx': 0.50, 'ty': 0.945, 'color': GREEN,
                'title': 'Botón GRABAR (fijo abajo)',
                'desc': 'Se pone verde al marcar persona + productos. Al pulsarlo guarda el registro y deja la pantalla en blanco lista para la siguiente persona.'
            },
        ],
        show_qr=True
    )
    ctx.show_page()
    surf.finish()
    print('Generated:', out_path)


def build_gestor_manual(version):
    out_path = os.path.join(ROOT, f'Manual_Gestor_v{version}.pdf')
    surf = cairo.PDFSurface(out_path, PAGE_W, PAGE_H)
    ctx = cairo.Context(surf)
    role_title = 'Manual de Usuario · Perfil GESTOR'
    total = 4

    # PAGE 1: 6-digit PIN & Biometrics
    build_single_phone_page(
        ctx, role_title, 1, total, version,
        '1. Acceso al Panel de Gestor',
        'Pulsa «Gestor» en la pantalla principal e introduce tu PIN personal de 6 dígitos.',
        '04_admin_login.png',
        [
            {
                'num': 1, 'tx': 0.16, 'ty': 0.045, 'color': PURPLE,
                'title': 'Volver al modo Operador',
                'desc': 'Pulsa «← Inicio» si necesitas volver a la pantalla de operadores.'
            },
            {
                'num': 2, 'tx': 0.50, 'ty': 0.27, 'color': RED,
                'title': 'PIN personal de 6 dígitos',
                'desc': 'Los PIN de gestión tienen siempre 6 dígitos exactos y se ocultan con puntos (•). Tras tu primer acceso nadie más podrá ver tu PIN.'
            },
            {
                'num': 3, 'tx': 0.50, 'ty': 0.355, 'color': GREEN,
                'title': 'Acceso rápido con Huella / Face ID',
                'desc': 'Tras entrar la primera vez con tu PIN, la app te ofrecerá activar Face ID o Huella en tu dispositivo para entrar con un toque.'
            },
            {
                'num': 4, 'tx': 0.50, 'ty': 0.785, 'color': PURPLE,
                'title': 'Entrar al panel',
                'desc': 'Al introducir los 6 dígitos se activa el botón. La app detecta automáticamente tu perfil de Gestor y tu provincia.'
            },
        ],
        tip={
            'title': 'Cambiar tu propio PIN',
            'body': 'Dentro del panel dispones de la pestaña «Cambiar mi PIN» para modificar tu clave de 6 dígitos cuando quieras y para activar o desactivar la huella / Face ID en tu dispositivo.',
            'bg': PURPLE_LIGHT, 'border': PURPLE, 'color': PURPLE
        }
    )
    ctx.show_page()

    # PAGE 2: Create Intervention & Dashboard
    build_single_phone_page(
        ctx, role_title, 2, total, version,
        '2. Alta de intervención y seguimiento',
        'Crea la intervención con el lugar, reparte el PIN a los operadores y controla los totales.',
        '05_gestor_dashboard.png',
        [
            {
                'num': 1, 'tx': 0.50, 'ty': 0.175, 'color': PURPLE,
                'title': 'Pestañas del panel',
                'desc': 'Alterna entre «Intervenciones» (solo verás las de tu provincia asignada) y «Cambiar mi PIN».'
            },
            {
                'num': 2, 'tx': 0.50, 'ty': 0.395, 'color': RED,
                'title': 'Lugar de intervención',
                'desc': 'Para dar de alta una emergencia solo tienes que indicar el lugar (ej. PK o estación) y pulsar «Crear intervención y generar PIN».'
            },
            {
                'num': 3, 'tx': 0.28, 'ty': 0.60, 'color': PURPLE,
                'title': 'Interruptor «Mostrar cerradas»',
                'desc': 'Por defecto solo ves las activas. Actívalo para ver las cerradas, editar sus totales, descargar su PDF bloqueado o generar el informe si se cerró sin él.'
            },
            {
                'num': 4, 'tx': 0.26, 'ty': 0.745, 'color': GREEN,
                'title': 'PIN de 4 dígitos para operadores',
                'desc': 'Comparte este código con todo el personal en vía. Los recuentos de personas y productos se actualizan solos cada 5 segundos.'
            },
        ]
    )
    ctx.show_page()

    # PAGE 3: Live Detail Modal
    build_single_phone_page(
        ctx, role_title, 3, total, version,
        '3. Ver detalle en vivo',
        'Pulsa «Ver detalle en vivo» en cualquier intervención para seguir cada entrega al segundo.',
        '06_detail_live.png',
        [
            {
                'num': 1, 'tx': 0.36, 'ty': 0.155, 'color': GREEN,
                'title': 'Actualización en vivo cada 3 s',
                'desc': 'El indicador «En vivo» muestra la hora exacta de la última actualización automática sin tener que salir ni recargar.'
            },
            {
                'num': 2, 'tx': 0.50, 'ty': 0.36, 'color': RED,
                'title': 'Resumen de personas atendidas',
                'desc': 'Total de personas sin doble cómputo y desglose exacto entre Hombres, Mujeres, Niños y Niñas.'
            },
            {
                'num': 3, 'tx': 0.50, 'ty': 0.56, 'color': PURPLE,
                'title': 'Resumen total de suministros',
                'desc': 'Recuento acumulado de Agua, Barrita energética, Manta, Toallitas refrescantes y Manta térmica.'
            },
            {
                'num': 4, 'tx': 0.50, 'ty': 0.77, 'color': RED,
                'title': 'Listado de últimos registros',
                'desc': 'Tabla cronológica con hora, tipo de persona, productos entregados y el nombre del operador que realizó cada entrega.'
            },
        ]
    )
    ctx.show_page()

    # PAGE 4: Close Choice + 7-Step Report Wizard (Bloques 1-9) + Locking
    draw_header_footer(ctx, role_title, 4, total, version)
    top_y = draw_section_banner(
        ctx,
        '4. Cerrar intervención y asistente de Informe PDF (Bloques 1-9)',
        'Al pulsar «Cerrar intervención» eliges si cerrar el informe ahora o solo cerrar. Una vez generado queda bloqueado.',
        y=80
    )

    p_w = 186
    p1_x = 58
    p2_x = PAGE_W - 58 - p_w
    p_y = top_y + 16

    # Labels above each phone
    draw_badge(ctx, p1_x + 12, p_y - 10, 1, color=PURPLE)
    draw_wrapped(ctx, 'Paso 1/7: Bloque 1', p1_x + 28, p_y - 6, p_w - 28, 12, color=PURPLE, size=10.0, bold=True)
    draw_badge(ctx, p2_x + 12, p_y - 10, 4, color=RED)
    draw_wrapped(ctx, 'Paso 4/7: Bloque 4', p2_x + 28, p_y - 6, p_w - 28, 12, color=RED, size=10.0, bold=True)

    _, ph = draw_phone_screenshot(ctx, '07_close_b1.png', p1_x, p_y + 6, p_w)
    draw_phone_screenshot(ctx, '08_close_b42.png', p2_x, p_y + 6, p_w)

    # Big arrow between phone 1 and phone 2
    mid_y = p_y + 6 + ph * 0.48
    draw_arrow(ctx, p1_x + p_w + 8, mid_y, p2_x - 8, mid_y, color=GREEN)

    # Explanation cards below the two phones
    info_y = p_y + ph + 16
    box_w = (PAGE_W - 64 - 12) / 2
    y1 = draw_tip_box(
        ctx, 32, info_y, box_w,
        '1. Decisión al cerrar y 7 pasos (Bloques 1-9)',
        'El sistema pregunta si quieres cerrar el informe. Con «No» solo cierra la intervención. Con «Sí» completas 7 pasos (Bloques 1 a 9, sin Bloque 10); tiempos, km, costes y totales se calculan solos.',
        bg=PURPLE_LIGHT, border_col=PURPLE, title_col=PURPLE
    )
    y2 = draw_tip_box(
        ctx, 32 + box_w + 12, info_y, box_w,
        '2. Bloqueo del informe y PDF oficial (solo Bloque 10 editable)',
        'Genera «AAAA_MM_DD Intervención Renfe <lugar>.pdf» con Bloques 1 a 9 fijos (no editables) y solo el Bloque 10 de firmas editable. Queda bloqueado para descarga ilimitada; solo Admin/SuperAdmin habilita uno nuevo.',
        bg=GREEN_BG, border_col=GREEN, title_col=GREEN
    )

    draw_qr_card(ctx, 32, max(y1, y2) + 12, PAGE_W - 64, qr_size=82)

    ctx.show_page()
    surf.finish()
    print('Generated:', out_path)


def build_admin_manual(version):
    out_path = os.path.join(ROOT, f'Manual_Admin_v{version}.pdf')
    surf = cairo.PDFSurface(out_path, PAGE_W, PAGE_H)
    ctx = cairo.Context(surf)
    role_title = 'Manual de Usuario · Perfil ADMIN (Provincial)'
    total = 3

    # PAGE 1: Admin Dashboard & Exclusive Edit Button
    build_single_phone_page(
        ctx, role_title, 1, total, version,
        '1. Panel de Admin y edición de intervenciones',
        'El Admin tiene todas las funciones del Gestor para su provincia, más edición de datos y alta de gestores.',
        '09_admin_interventions.png',
        [
            {
                'num': 1, 'tx': 0.36, 'ty': 0.055, 'color': PURPLE,
                'title': 'Ámbito provincial automático',
                'desc': 'La cabecera confirma tu perfil «Panel de Admin» y tu provincia de Andalucía (ej. Málaga). Solo verás datos de tu provincia.'
            },
            {
                'num': 2, 'tx': 0.68, 'ty': 0.175, 'color': RED,
                'title': 'Pestaña exclusiva «Gestores»',
                'desc': 'Accede aquí para dar de alta nuevos Gestores de tu provincia, consultar sus estados y resetear sus PINs.'
            },
            {
                'num': 3, 'tx': 0.30, 'ty': 0.725, 'color': GREEN,
                'title': 'Botón exclusivo «Editar»',
                'desc': 'Solo Admin y SuperAdmin ven este botón. Permite corregir el Lugar de intervención inicial en cualquier momento.'
            },
            {
                'num': 4, 'tx': 0.70, 'ty': 0.725, 'color': PURPLE,
                'title': 'Cierre, bloqueo y «Permitir nuevo informe»',
                'desc': 'Cierra con o sin informe (Bloques 1-9) y edita totales en cerradas. Solo Admin y SuperAdmin ven «Permitir nuevo informe» para desbloquear un informe ya generado.'
            },
        ],
        tip={
            'title': 'Diferencia entre Admin y SuperAdmin',
            'body': 'Un Admin gestiona únicamente su provincia (intervenciones y gestores). El SuperAdmin ve las 8 provincias de Andalucía, puede crear Gestores, Admins y SuperAdmins, y es el único que puede eliminar intervenciones y todo su contenido (con confirmación previa).',
            'bg': PURPLE_LIGHT, 'border': PURPLE, 'color': PURPLE
        }
    )
    ctx.show_page()

    # PAGE 2: Creating Gestores in your Province
    build_single_phone_page(
        ctx, role_title, 2, total, version,
        '2. Dar de alta nuevos Gestores',
        'Crea accesos personales de 6 dígitos para los gestores de tu misma provincia.',
        '10_admin_staff.png',
        [
            {
                'num': 1, 'tx': 0.50, 'ty': 0.43, 'color': RED,
                'title': 'Nombre y apellidos del Gestor',
                'desc': 'Introduce el nombre completo de la persona que va a gestionar intervenciones.'
            },
            {
                'num': 2, 'tx': 0.50, 'ty': 0.53, 'color': PURPLE,
                'title': 'Perfil fijo «Gestor»',
                'desc': 'Como Admin provincial, los nuevos usuarios se crean automáticamente con perfil Gestor.'
            },
            {
                'num': 3, 'tx': 0.50, 'ty': 0.63, 'color': PURPLE,
                'title': 'Provincia bloqueada a la tuya',
                'desc': 'El nuevo gestor queda asignado automáticamente a tu provincia (ej. Málaga) y solo verá intervenciones de esa provincia.'
            },
            {
                'num': 4, 'tx': 0.50, 'ty': 0.745, 'color': GREEN,
                'title': 'PIN de 6 dígitos (automático o manual)',
                'desc': 'Si dejas este campo vacío, el sistema genera un PIN único de 6 dígitos automáticamente. También puedes escribir tú uno de 6 números.'
            },
        ]
    )
    ctx.show_page()

    # PAGE 3: Staff List, PIN Privacy (******) and Ver PIN button
    build_single_phone_page(
        ctx, role_title, 3, total, version,
        '3. Control de PINs y privacidad (******)',
        'Todos los PINs aparecen ocultos con asteriscos a primera vista. Solo los permitidos tienen botón «Ver PIN».',
        '11_admin_staff_list.png',
        [
            {
                'num': 1, 'tx': 0.56, 'ty': 0.37, 'color': PURPLE,
                'title': 'Tu propio PIN: botón «Ver PIN»',
                'desc': 'A primera vista aparece con asteriscos («******»). Pulsa «Ver PIN» para mostrarlo temporalmente u «Ocultar» para volver a taparlo.'
            },
            {
                'num': 2, 'tx': 0.56, 'ty': 0.585, 'color': GREEN,
                'title': 'Recién creado: «Ver PIN» y «Copiar»',
                'desc': 'Mientras el gestor no haya entrado («Pendiente 1er acceso»), puedes pulsar «Ver PIN» o «Copiar» para entregárselo de forma segura.'
            },
            {
                'num': 3, 'tx': 0.30, 'ty': 0.80, 'color': RED,
                'title': 'Tras su 1er acceso: oculto para siempre',
                'desc': 'En cuanto el gestor entra por primera vez, desaparece el botón «Ver PIN» y el servidor solo devuelve «******» por seguridad.'
            },
            {
                'num': 4, 'tx': 0.58, 'ty': 0.80, 'color': RED,
                'title': 'Cambiar PIN o Eliminar acceso',
                'desc': 'Si olvida su clave, pulsa «Cambiar PIN» para asignarle una nueva de 6 dígitos (podrás verla con «Ver PIN» hasta que entre). Usa «Eliminar» para revocar su acceso.'
            },
        ],
        show_qr=True
    )
    ctx.show_page()
    surf.finish()
    print('Generated:', out_path)


def cleanup_old_manuals(current_version):
    for prefix in ('Manual_Operador_v', 'Manual_Gestor_v', 'Manual_Admin_v'):
        for path in glob.glob(os.path.join(ROOT, f'{prefix}*.pdf')):
            if not path.endswith(f'v{current_version}.pdf'):
                os.remove(path)
                print('Removed old manual:', os.path.basename(path))


def main():
    version = read_app_version()
    cleanup_old_manuals(version)
    build_operator_manual(version)
    build_gestor_manual(version)
    build_admin_manual(version)
    print(f'All 3 manuals built cleanly for v{version}!')


if __name__ == '__main__':
    main()
