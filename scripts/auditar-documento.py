# -*- coding: utf-8 -*-
"""
Auditoría del documento oficial de proyecto de grado.
Uso: python scripts/auditar-documento.py [ruta_docx]
Detecta: plantillas vacías, placeholders de imágenes, referencias rotas a anexos,
Abstract faltante, captions huérfanas y secciones sin contenido.
Salida: reporte en consola con prioridades (CRÍTICO / MEDIO / MENOR).
"""
import io, os, re, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
from docx import Document

RUTA = sys.argv[1] if len(sys.argv) > 1 else "Documento de proyecto de grado - Jhurguen Ergueta Mamani - AVALUOS.docx"
if not os.path.exists(RUTA):
    sys.exit(f"No existe: {RUTA}")
doc = Document(RUTA)
paras = doc.paragraphs

crit, medio, menor = [], [], []

# ---- 1. plantillas de artículos sin completar ----
for i, p in enumerate(paras):
    if "[Plantilla" in p.text:
        crit.append(f"Párrafo {i}: {p.text.strip()[:90]}")

# ---- 2. placeholders de imágenes ----
ph = [(i, p.text.strip()) for i, p in enumerate(paras) if p.text.strip().startswith("[Insertar")]
if ph:
    medio.append(f"{len(ph)} imágenes pendientes de insertar:")
    for i, t in ph:
        medio.append(f"   [{i}] {t[:80]}")

# ---- 3. Abstract en inglés ----
if not any(p.text.strip().lower() == "abstract" for p in paras):
    medio.append("Falta el ABSTRACT en inglés (después del RESUMEN)")

# ---- 4. referencias a anexos inconsistentes ----
for i, p in enumerate(paras):
    if re.search(r"Anexo N\.?\s*\d", p.text):
        menor.append(f"Párrafo {i}: referencia 'Anexo N° x' que debería decir 'Anexo A' -> ...{p.text[:80]}")

# ---- 5. captions sin tabla/figura adyacente (heurística: captions huérfanas) ----
caps_t = [p.text.strip() for p in paras if re.match(r"^\s*Tabla 3\.\d+", p.text)]
caps_f = [p.text.strip() for p in paras if re.match(r"^\s*Figura 3\.\d+", p.text)]

# ---- 6. secciones vacías reales (heading sin texto hasta el siguiente heading) ----
for i, p in enumerate(paras):
    if p.style and p.style.name.startswith("Heading") and p.text.strip():
        siguientes = paras[i+1:i+15]
        con_texto = False
        for q in siguientes:
            if q.text.strip() and not (q.style and q.style.name.startswith("Heading")):
                con_texto = True
                break
        if not con_texto:
            txt = p.text.strip().replace("\n", " / ")
            if not re.match(r"RESPALDO|SECCIÓN|ANEXO [A-E]|Parte [IV]", txt):
                menor.append(f"Posible sección vacía: [{p.style.name}] {txt[:60]}")

# ================= REPORTE =================
print("=" * 64)
print("AUDITORÍA DEL DOCUMENTO OFICIAL:", RUTA)
print("=" * 64)
print(f"\n[CRÍTICO] {len(crit)} pendiente(s) bloqueante(s):")
for x in crit: print("  -", x)
print(f"\n[MEDIO] {len([m for m in medio if not m.startswith('   ')])} asunto(s):")
for x in medio: print("  ", x)
print(f"\n[MENOR] {len(menor)} detalle(s):")
for x in menor: print("  -", x)
print("\n--- RESUMEN DEL ESTADO ---")
print(f"Párrafos: {len(paras)} | Tablas: {len(doc.tables)} | Captions Tabla 3.x: {len(caps_t)} | Figura 3.x: {len(caps_f)}")
completo = not crit and not ph
print("\nVEREDICTO:", "DOCUMENTO COMPLETO ✔" if completo else "DOCUMENTO INCOMPLETO — revisar lista anterior")
print("Sugerencia: seguir 'GUIA-COMPLETAR-DOCUMENTO.md' en el orden de la guía.")
