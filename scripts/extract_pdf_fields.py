#!/usr/bin/env python3
"""
Extrae las coordenadas exactas (en puntos PDF, origen abajo-izquierda) de todas las celdas editables
de plantilla_informe.docx -> plantilla_informe.pdf usando marcadores temporales y pdftotext -bbox.
Genera:
  - plantilla_informe.pdf (plantilla oficial limpia de 9 páginas idéntica al Word)
  - pdf_fields.json (mapa exacto de todos los campos AcroForm editables)
"""

import copy
import json
import os
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
NS = {'w': W_NS}
PAGE_H = 841.89


def set_cell_text(tc, text):
    ps = tc.findall('w:p', NS)
    if not ps:
        return
    p0 = ps[0]
    for extra in ps[1:]:
        tc.remove(extra)
    pPr = p0.find('w:pPr', NS)
    for ch in list(p0):
        if ch is not pPr:
            p0.remove(ch)
    r = ET.SubElement(p0, f'{{{W_NS}}}r')
    t = ET.SubElement(r, f'{{{W_NS}}}t')
    t.text = text


def get_col_widths_pt(tbl):
    """Lee los anchos de columna de w:tblGrid en twips y los convierte a puntos PDF (1 pt = 20 twips)."""
    grid = tbl.find('w:tblGrid', NS)
    if grid is None:
        return []
    cols = []
    for gc in grid.findall('w:gridCol', NS):
        w = int(gc.attrib.get(f'{{{W_NS}}}w', '1440'))
        cols.append(w / 20.0)
    return cols


def get_cell_width_pt(tc, col_widths, col_idx):
    tcPr = tc.find('w:tcPr', NS)
    if tcPr is not None:
        tcW = tcPr.find('w:tcW', NS)
        if tcW is not None and tcW.attrib.get(f'{{{W_NS}}}type') in (None, 'dxa'):
            val = tcW.attrib.get(f'{{{W_NS}}}w')
            if val and val.isdigit():
                return int(val) / 20.0
    if col_idx < len(col_widths):
        return col_widths[col_idx]
    return 120.0


def main():
    src_docx = os.path.join(ROOT, 'plantilla_informe.docx')
    out_pdf = os.path.join(ROOT, 'plantilla_informe.pdf')

    # 1. Generar plantilla_informe.pdf limpia (exactamente idéntica al Word)
    subprocess.check_call([
        'libreoffice', '-env:UserInstallation=file:///tmp/lo_profile',
        '--headless', '--convert-to', 'pdf', '--outdir', '/tmp', src_docx
    ])
    shutil.copy('/tmp/plantilla_informe.pdf', out_pdf)

    # 2. Insertar marcadores únicos en cada celda editable de una copia temporal
    with zipfile.ZipFile(src_docx, 'r') as zin:
        raw_xml = zin.read('word/document.xml')

    for prefix, uri in re.findall(r'xmlns:([a-zA-Z0-9_]+)="([^"]+)"', raw_xml.decode('utf-8')):
        ET.register_namespace(prefix, uri)

    root = ET.fromstring(raw_xml)
    body = root.find('w:body', NS)
    tables = body.findall('w:tbl', NS)

    field_meta = {}  # marker -> { name, type, width_pt, height_pt }

    def mark(tbl_idx, row_idx, col_idx, name, ftype='text', height_pt=18.0):
        tbl = tables[tbl_idx]
        col_widths = get_col_widths_pt(tbl)
        rows = tbl.findall('w:tr', NS)
        if row_idx >= len(rows):
            return
        tcs = rows[row_idx].findall('w:tc', NS)
        if col_idx >= len(tcs):
            return
        tc = tcs[col_idx]
        w_pt = get_cell_width_pt(tc, col_widths, col_idx)
        marker = f'MK{len(field_meta):03d}Z'
        set_cell_text(tc, marker)
        field_meta[marker] = {
            'name': name,
            'type': ftype,
            'w_pt': round(w_pt, 1),
            'h_pt': height_pt,
        }

    # Bloque 1 (table 1): 12 filas, col 1
    b1_keys = [
        'b1_codigo_renfe', 'b1_codigo_cre', 'b1_fecha', 'b1_hora_alerta',
        'b1_hora_desactivacion', 'b1_punto_operativo', 'b1_coa', 'b1_tipo_incidencia',
        'b1_trenes_afectados', 'b1_ubicacion', 'b1_personas_afectadas', 'b1_enlace_renfe',
    ]
    for r, k in enumerate(b1_keys):
        mark(1, r, 1, k, 'text', 18.0)

    # Bloque 2 (table 2): filas 1..9, cols 1..4 (Nombre, Perfil, Vinculación, Formación)
    for r in range(1, 10):
        mark(2, r, 1, f'b2_nombre_{r}', 'text', 17.0)
        mark(2, r, 2, f'b2_perfil_{r}', 'text', 17.0)
        mark(2, r, 3, f'b2_vinc_{r}', 'text', 17.0)
        mark(2, r, 4, f'b2_form_{r}', 'text', 17.0)

    # Bloque 3 Cronología (table 3): filas 1..10, cols 1..2
    for r in range(1, 11):
        mark(3, r, 1, f'b3_hora_{r}', 'text', 17.0)
        mark(3, r, 2, f'b3_obs_{r}', 'text', 17.0)

    # Tiempos calculados (table 4): filas 0..3, col 1
    for r in range(4):
        mark(4, r, 1, f'b3_tiempo_{r+1}', 'text', 17.0)

    # Bloque 4.1 Descripción (table 5): fila 0, col 0 (multiline)
    mark(5, 0, 0, 'b41_descripcion', 'multiline', 56.0)

    # Bloque 4.2 Actuaciones realizadas (table 6): filas 1..7, col 2 (obs); checkboxes se leen de ☐
    b42_keys = ['alimentos', 'abrigo', 'vulnerabilidad', 'acompanamiento', 'sanitaria', 'pap', 'pavaff']
    for idx, k in enumerate(b42_keys):
        mark(6, idx + 1, 2, f'b42_obs_{k}', 'text', 22.0)

    # Bloque 5.1 Personas atendidas (table 7): filas 1..5, cols 1..2
    for r in range(1, 6):
        mark(7, r, 1, f'b51_num_{r}', 'text', 18.0)
        mark(7, r, 2, f'b51_obs_{r}', 'text', 18.0)

    # Bloque 5.2 Vulnerabilidad (table 8): filas 1..4, cols 1..2
    for r in range(1, 5):
        mark(8, r, 1, f'b52_num_{r}', 'text', 18.0)
        mark(8, r, 2, f'b52_obs_{r}', 'text', 18.0)

    # Bloque 6 Material (table 9): filas 1..7 (col 2 cantidad, col 4 total) + fila 8 col 4 subtotal
    b6_keys = ['manta', 'manta_sirius', 'agua', 'barrita', 'toallitas', 'otros1', 'otros2']
    for idx, k in enumerate(b6_keys):
        mark(9, idx + 1, 2, f'b6_qty_{k}', 'text', 17.0)
        mark(9, idx + 1, 4, f'b6_cost_{k}', 'text', 17.0)
    mark(9, 8, 4, 'b6_subtotal', 'text', 18.0)

    # Bloque 7.1 Desplazamiento (table 10): filas 1..4 cols 0..4, fila 5 col 4 subtotal
    for r in range(1, 5):
        for c in range(5):
            mark(10, r, c, f'b71_r{r}_c{c}', 'text', 17.0)
    mark(10, 5, 4, 'b71_subtotal', 'text', 18.0)

    # Bloque 7.2 Dietas (table 11): filas 1..6 cols 0..3, fila 7 col 3 subtotal
    for r in range(1, 7):
        for c in range(4):
            mark(11, r, c, f'b72_r{r}_c{c}', 'text', 17.0)
    mark(11, 7, 3, 'b72_subtotal', 'text', 18.0)

    # Bloque 7.3 Otros gastos (table 12): filas 1..4 cols 0..2, fila 5 col 2 subtotal
    for r in range(1, 5):
        for c in range(3):
            mark(12, r, c, f'b73_r{r}_c{c}', 'text', 17.0)
    mark(12, 5, 2, 'b73_subtotal', 'text', 18.0)

    # Bloque 7.4 Resumen costes (table 13): filas 1..5, col 1
    for r in range(1, 6):
        mark(13, r, 1, f'b74_row_{r}', 'text', 18.0)

    # Bloque 8.1, 8.2, 8.3, 8.4 (tables 14..17): multiline
    for idx, t_idx in enumerate([14, 15, 16, 17], start=1):
        mark(t_idx, 0, 0, f'b8_{idx}', 'multiline', 54.0)

    # Guardar copia temporal con marcadores y convertir a PDF
    marker_docx = '/tmp/plantilla_markers.docx'
    with zipfile.ZipFile(src_docx, 'r') as zin, zipfile.ZipFile(marker_docx, 'w') as zout:
        for item in zin.infolist():
            if item.filename == 'word/document.xml':
                zout.writestr(item, ET.tostring(root, encoding='utf-8', xml_declaration=True))
            else:
                zout.writestr(item, zin.read(item.filename))

    subprocess.check_call([
        'libreoffice', '-env:UserInstallation=file:///tmp/lo_profile',
        '--headless', '--convert-to', 'pdf', '--outdir', '/tmp', marker_docx
    ])

    # 3. Extraer bounding boxes con pdftotext -bbox
    bbox_html = subprocess.check_output(['pdftotext', '-bbox', '/tmp/plantilla_markers.pdf', '-']).decode('utf-8')
    # Parsear páginas y palabras
    fields_out = []
    page_idx = -1
    for line in bbox_html.splitlines():
        if '<page ' in line:
            page_idx += 1
        m = re.search(r'<word xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">(MK\d{3}Z)</word>', line)
        if m:
            xmin, ymin, xmax, ymax, marker = float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4)), m.group(5)
            meta = field_meta[marker]
            ftype = meta['type']
            # Convertir de coordenadas top-down (pdftotext) a bottom-up (PDF AcroForm)
            if ftype == 'checkbox':
                # Centrado sobre el cuadro ☐
                size = 12.0
                fx = round(xmin - 1.0, 1)
                fy = round(PAGE_H - ymax - 1.0, 1)
                fw = size
                fh = size
            elif ftype == 'multiline':
                fx = round(xmin - 2.0, 1)
                fh = meta['h_pt']
                fy = round(PAGE_H - ymin - fh + 2.0, 1)
                fw = round(max(120.0, meta['w_pt'] - 10.0), 1)
            else:
                fx = round(xmin - 2.0, 1)
                fh = meta['h_pt']
                fy = round(PAGE_H - ymax - 3.0, 1)
                fw = round(max(36.0, meta['w_pt'] - 10.0), 1)

            fields_out.append({
                'name': meta['name'],
                'page': page_idx,
                'x': fx,
                'y': fy,
                'w': fw,
                'h': fh,
                'type': ftype,
            })

    # 4. Extraer las 15 casillas ☐ exactas (7 de Bloque 4.2 + 8 de Bloque 9) de plantilla_informe.pdf
    base_bbox = subprocess.check_output(['pdftotext', '-bbox', out_pdf, '-']).decode('utf-8')
    chk_names = [f'b42_chk_{k}' for k in b42_keys] + [f'b9_chk_{r+1}' for r in range(8)]
    chk_idx = 0
    page_idx = -1
    for line in base_bbox.splitlines():
        if '<page ' in line:
            page_idx += 1
        m = re.search(r'<word xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">☐</word>', line)
        if m and chk_idx < len(chk_names):
            xmin, ymin, xmax, ymax = float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4))
            size = 13.0
            cx = (xmin + xmax) / 2.0
            cy = PAGE_H - (ymin + ymax) / 2.0
            fields_out.append({
                'name': chk_names[chk_idx],
                'page': page_idx,
                'x': round(cx - size / 2.0, 1),
                'y': round(cy - size / 2.0, 1),
                'w': size,
                'h': size,
                'type': 'checkbox',
            })
            chk_idx += 1

    out_json = os.path.join(ROOT, 'pdf_fields.json')
    with open(out_json, 'w', encoding='utf-8') as f:
        json.dump(fields_out, f, ensure_ascii=False, indent=2)

    print(f'Extracted {len(fields_out)} total editable PDF fields ({chk_idx} checkboxes) into pdf_fields.json!')


if __name__ == '__main__':
    main()
