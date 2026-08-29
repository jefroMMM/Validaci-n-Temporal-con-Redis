from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "entregables" / "Validacion_Temporal_con_Redis_OTP.docx"
EVIDENCE = ROOT / "docs" / "evidencias"

BLUE = "2E74B5"
DARK = "1F4D78"
INK = "0B2545"
GRAY = "5B6472"
LIGHT = "F2F4F7"

def set_font(run, size=None, color=None, bold=None, italic=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
    run._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
    if size: run.font.size = Pt(size)
    if color: run.font.color.rgb = RGBColor.from_string(color)
    if bold is not None: run.bold = bold
    if italic is not None: run.italic = italic

def shade(cell, color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), color)
    tc_pr.append(shd)

def set_cell_text(cell, text, bold=False, color=INK):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(text)
    set_font(r, 9.5, color, bold)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER

def set_table_widths(table, widths):
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    table.autofit = False
    for row in table.rows:
        for i, width in enumerate(widths):
            row.cells[i].width = Inches(width)

def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.style = f"Heading {level}"
    p.paragraph_format.keep_with_next = True
    p.add_run(text)
    return p

def add_body(doc, text, bold_prefix=None):
    p = doc.add_paragraph()
    p.style = "Normal"
    if bold_prefix and text.startswith(bold_prefix):
        r = p.add_run(bold_prefix)
        set_font(r, 11, INK, True)
        r = p.add_run(text[len(bold_prefix):])
        set_font(r, 11, INK)
    else:
        r = p.add_run(text)
        set_font(r, 11, INK)
    return p

def add_bullets(doc, values):
    for value in values:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run(value)
        set_font(r, 11, INK)

def add_numbered(doc, values):
    for value in values:
        p = doc.add_paragraph(style="List Number")
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run(value)
        set_font(r, 11, INK)

def add_caption(doc, title, description):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(12)
    r = p.add_run(title + ". ")
    set_font(r, 9.5, DARK, True)
    r = p.add_run(description)
    set_font(r, 9.5, GRAY)

def add_evidence(doc, filename, title, description):
    image = EVIDENCE / filename
    doc.add_picture(str(image), width=Inches(6.25))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    doc.paragraphs[-1].paragraph_format.keep_with_next = True
    add_caption(doc, title, description)

def add_page_field(paragraph):
    run = paragraph.add_run()
    fld_char1 = OxmlElement("w:fldChar")
    fld_char1.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = " PAGE "
    fld_char2 = OxmlElement("w:fldChar")
    fld_char2.set(qn("w:fldCharType"), "end")
    run._r.append(fld_char1); run._r.append(instr_text); run._r.append(fld_char2)

doc = Document()
section = doc.sections[0]
section.top_margin = Inches(1); section.bottom_margin = Inches(1)
section.left_margin = Inches(1); section.right_margin = Inches(1)
section.header_distance = Inches(0.492); section.footer_distance = Inches(0.492)

styles = doc.styles
normal = styles["Normal"]
normal.font.name = "Calibri"; normal.font.size = Pt(11); normal.font.color.rgb = RGBColor.from_string(INK)
normal.paragraph_format.space_after = Pt(6); normal.paragraph_format.line_spacing = 1.10
for level, size, color, before, after in [(1, 16, BLUE, 16, 8), (2, 13, BLUE, 12, 6), (3, 12, DARK, 8, 4)]:
    style = styles[f"Heading {level}"]
    style.font.name = "Calibri"; style.font.size = Pt(size); style.font.color.rgb = RGBColor.from_string(color)
    style.font.bold = True; style.paragraph_format.space_before = Pt(before); style.paragraph_format.space_after = Pt(after)

header = section.header.paragraphs[0]
header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
r = header.add_run("VALIDACIÓN TEMPORAL CON REDIS · INFORME TÉCNICO")
set_font(r, 8.5, GRAY, True)
footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
r = footer.add_run("Seminario · Página ")
set_font(r, 8.5, GRAY)
add_page_field(footer)

# Opening memo masthead (no cover page)
p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(12); p.paragraph_format.space_after = Pt(3)
r = p.add_run("INFORME TÉCNICO")
set_font(r, 10, BLUE, True)
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(5)
r = p.add_run("Validación Temporal con Redis mediante OTP")
set_font(r, 23, INK, True)
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(16)
r = p.add_run("Implementación, seguridad, pruebas y evidencias funcionales")
set_font(r, 13, GRAY)

metadata = doc.add_table(rows=4, cols=2)
set_table_widths(metadata, [1.35, 5.15])
for cell in metadata.columns[0].cells: shade(cell, LIGHT)
for row, (label, value) in zip(metadata.rows, [
    ("Proyecto", "Aplicación web de OTP temporal con Redis"),
    ("Vigencia", "60 segundos administrados por Redis"),
    ("Repositorio", "https://github.com/jefroMMM/Validaci-n-Temporal-con-Redis"),
    ("Alcance", "Sin carátula; evidencias reales incluidas en el cuerpo del informe"),
]):
    set_cell_text(row.cells[0], label, True, DARK); set_cell_text(row.cells[1], value)

add_heading(doc, "1. Introducción")
add_body(doc, "La validación temporal mediante códigos de un solo uso (OTP) permite comprobar la posesión de un canal de correo sin conservar códigos de acceso de forma permanente. Esta solución implementa el flujo completo de solicitud, entrega y consumo de OTP, usando Redis como almacén efímero y Mailpit como buzón SMTP local de prueba.")

add_heading(doc, "2. Objetivo")
add_body(doc, "Construir una aplicación web funcional y segura que genere OTP dinámicamente en el backend, los entregue por correo, los valide durante una ventana real de 60 segundos y los invalide inmediatamente después de un uso exitoso, incluso frente a solicitudes concurrentes.")

add_heading(doc, "3. Tecnologías utilizadas")
table = doc.add_table(rows=1, cols=3)
set_table_widths(table, [1.65, 2.1, 2.75])
for c, value in zip(table.rows[0].cells, ["Tecnología", "Uso", "Justificación"]): shade(c, LIGHT); set_cell_text(c, value, True, DARK)
for values in [
    ("Node.js + TypeScript", "Backend HTTP", "Tipado estricto y servicios separados."),
    ("Express + Helmet", "API e interfaz estática", "Rutas JSON y cabeceras de seguridad."),
    ("Redis 7", "Estado temporal", "TTL real, claves efímeras y Lua atómico."),
    ("Nodemailer + Mailpit", "Correo SMTP", "Entrega local verificable sin exponer secretos."),
    ("Vitest + Supertest", "Pruebas", "Integración de endpoints y concurrencia."),
    ("Docker Compose", "Infraestructura", "Arranque reproducible de Redis y Mailpit."),
]:
    cells = table.add_row().cells
    for cell, value in zip(cells, values): set_cell_text(cell, value)

add_heading(doc, "4. Arquitectura de la solución")
add_body(doc, "La interfaz estática solicita el correo y envía peticiones JSON al backend. El backend normaliza y valida los datos, genera criptográficamente el OTP, almacena solamente su HMAC en Redis con expiración y envía el valor por SMTP a Mailpit. La validación vuelve al backend, que ejecuta el consumo atómico contra Redis.")
arch = doc.add_table(rows=1, cols=3)
set_table_widths(arch, [2.1, 2.25, 2.15])
for cell, text in zip(arch.rows[0].cells, ["Interfaz web", "Backend TypeScript", "Redis / Mailpit"]): shade(cell, LIGHT); set_cell_text(cell, text, True, DARK)
row = arch.add_row().cells
set_cell_text(row[0], "Correo y OTP; contador solo informativo.")
set_cell_text(row[1], "Generación segura, HMAC, validación, límites y respuestas seguras.")
set_cell_text(row[2], "TTL/operación Lua y correo SMTP visualizable.")

add_heading(doc, "5. Funcionamiento del flujo OTP")
add_numbered(doc, [
    "El usuario ingresa un correo con formato válido y solicita un OTP.",
    "El backend crea seis dígitos con crypto.randomInt y deriva un HMAC del correo normalizado y el OTP.",
    "Redis sustituye cualquier código anterior y asigna EX 60 a la nueva clave.",
    "Nodemailer entrega el OTP a Mailpit; la respuesta de API no contiene el código.",
    "El usuario ingresa el OTP. El backend calcula el HMAC candidato y Redis decide atómicamente si lo consume.",
    "Si coincide, Redis borra la clave de inmediato; si no, o si ya no existe, el usuario recibe el mismo mensaje genérico.",
])

add_heading(doc, "6. Uso de Redis y convención de claves")
add_body(doc, "La clave usa la convención otp:v1:<HMAC-SHA-256-del-correo-normalizado>. El correo no queda expuesto en el nombre de la clave. El valor tampoco es el OTP: es un HMAC-SHA-256 de 64 caracteres. Las claves de límites usan el prefijo rate:v1: y separan categoría, correo/IP e identificador opaco.")

add_heading(doc, "7. TTL de 60 segundos")
add_body(doc, "El backend aplica SET con EX 60. Por diseño, Redis es la autoridad temporal: no importa si el contador del navegador continúa, se atrasa o se detiene. La ejecución real de evidencia registró un PTTL inicial de 59,997 ms y, después de esperar 61,014 ms, Redis respondió EXISTS = 0 y TTL = -2 (clave inexistente).")

add_heading(doc, "8. Invalidación y prevención de reutilización")
add_body(doc, "Una validación correcta elimina la clave inmediatamente. Por lo tanto, el mismo OTP no puede reutilizarse. La solicitud de un OTP nuevo hace SET sobre la misma clave y sustituye el HMAC anterior; el primer código deja de ser válido aun cuando no hubiese caducado.")

add_heading(doc, "9. Seguridad de las respuestas")
add_bullets(doc, [
    "Correo inválido: se informa únicamente para que el usuario corrija el campo de solicitud.",
    "OTP con formato inválido, incorrecto, vencido, ausente o utilizado: se responde 401 con el mismo texto genérico.",
    "No se incluyen stack traces, errores de Redis, valores HMAC, OTP ni secreto de aplicación en las respuestas.",
    "Las rutas OTP envían Cache-Control: no-store para evitar guardar respuestas sensibles.",
])

add_heading(doc, "10. Manejo de concurrencia y validación atómica")
add_body(doc, "Una implementación GET seguido de DEL permitiría que dos peticiones lean un código válido antes de que alguna lo borre. Para evitarlo, se usa Lua/EVAL: el script obtiene el valor, verifica la coincidencia del HMAC y ejecuta DEL antes de retornar éxito. Redis ejecuta el script como una sola operación, así que solamente un consumidor puede recibir éxito. La evidencia simultánea obtuvo exactamente un éxito, una petición rechazada y EXISTS = 0 al final.")

add_heading(doc, "11. Pruebas realizadas")
add_bullets(doc, [
    "Solicitud OTP, ausencia del OTP en la respuesta API, correo real recibido en Mailpit y TTL cercano a 60 segundos.",
    "Validación correcta, eliminación inmediata de la clave, OTP incorrecto, inexistente, reutilizado y reemplazo por un nuevo OTP.",
    "Entrada de correo y OTP inválida, respuestas genéricas y dos validaciones concurrentes.",
    "Expiración real: espera superior a 60 segundos, desaparición de la clave y rechazo seguro.",
    "Typecheck, lint, build, seis pruebas rápidas de integración, prueba de expiración real y auditoría de dependencias sin vulnerabilidades de producción.",
])

add_heading(doc, "12. Capturas de evidencia")
evidences = [
    ("01-interfaz-solicitud-otp.png", "Figura 1. Interfaz solicitando OTP", "Formulario de correo con los controles de solicitud y la indicación de vigencia administrada por Redis."),
    ("02-otp-recibido-mailpit.png", "Figura 2. OTP recibido en Mailpit", "Correo real enviado por SMTP local; muestra el OTP temporal y la advertencia de 60 segundos."),
    ("03-clave-redis-existente.png", "Figura 3. Clave temporal existente", "Ejecución real que verifica EXISTS = 1 y que Redis almacena HMAC, no el OTP en claro."),
    ("04-ttl-redis.png", "Figura 4. TTL cercano a 60 segundos", "PTTL real de 59,997 ms justo después de solicitar el código."),
    ("05-validacion-exitosa.png", "Figura 5. Validación exitosa", "La interfaz confirma el consumo y eliminación del código."),
    ("06-validacion-fallida-generica.png", "Figura 6. Validación fallida segura", "Un código incorrecto recibe el mensaje genérico, sin revelar su causa."),
    ("07-expiracion-real-clave-desaparecida.png", "Figura 7. Expiración real y clave eliminada", "Tras 61,014 ms, EXISTS = 0, TTL = -2 y el intento es rechazado con el mensaje genérico."),
    ("08-reutilizacion-otp-rechazada.png", "Figura 8. Reutilización rechazada", "El OTP ya consumido no puede volver a validarse."),
    ("09-pruebas-automatizadas.png", "Figura 9. Pruebas automatizadas", "Typecheck, lint, build y seis pruebas de integración rápidas completaron correctamente."),
    ("10-concurrencia-atomica.png", "Figura 10. Prueba de concurrencia", "Dos validaciones simultáneas producen exactamente un éxito y la clave desaparece."),
]
for index, evidence in enumerate(evidences):
    add_evidence(doc, *evidence)
    if index < len(evidences) - 1:
        doc.add_page_break()

add_heading(doc, "13. Enlace del repositorio")
add_body(doc, "Repositorio oficial: https://github.com/jefroMMM/Validaci-n-Temporal-con-Redis")

add_heading(doc, "14. Conclusiones")
add_body(doc, "La aplicación cumple el objetivo de implementar validación temporal de OTP con estado no permanente. Redis aporta expiración eficiente y consumo atómico; el backend conserva la lógica criptográfica, de transporte y de seguridad. Las pruebas y las evidencias muestran el envío de correo, el TTL real, la eliminación al validar, la expiración y el comportamiento correcto bajo concurrencia.")

add_heading(doc, "15. Respuestas a preguntas de análisis")
add_heading(doc, "¿Por qué no se debería informar si el código fue incorrecto, expiró, no existe o ya fue utilizado?", 2)
add_body(doc, "Diferenciar esos estados permite a un atacante descubrir si hubo una solicitud activa, comprobar si un código ya fue usado y obtener señales para enumerar cuentas o ajustar intentos. La misma respuesta reduce información observable y preserva la confidencialidad del estado temporal.")
add_heading(doc, "¿Qué podría suceder si dos solicitudes intentan validar simultáneamente el mismo código?", 2)
add_body(doc, "Sin atomicidad ambas solicitudes podrían leer el código como válido antes del borrado y ambas serían aceptadas, rompiendo la propiedad de un solo uso. El Lua EVAL implementado agrupa comparación y DEL en Redis; por eso la evidencia real obtuvo un solo éxito.")
add_heading(doc, "¿Qué responsabilidades corresponden a Redis y cuáles deberían permanecer en una base de datos transaccional?", 2)
add_body(doc, "Redis es apropiado para estados efímeros de corta vida: OTP, TTL, límites de intentos, operaciones atómicas simples y caché. Una base de datos transaccional debe conservar datos de negocio y auditoría durable, usuarios, decisiones de autorización, historial de seguridad y cambios que requieran integridad relacional, respaldo y trazabilidad a largo plazo.")

OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(OUT)
print(OUT)
