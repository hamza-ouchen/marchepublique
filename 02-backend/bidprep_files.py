"""Bounded document intake and deterministic exports."""
from hashlib import sha256
from html import escape
from io import BytesIO
from pathlib import Path, PurePosixPath
import os
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import BadZipFile, ZIP_DEFLATED, ZipFile
from xml.etree import ElementTree

from fastapi import HTTPException

MAX_FILE = 6 * 1024 * 1024
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_TYPES = {
    ".pdf": "application/pdf", ".docx": DOCX, ".xlsx": XLSX,
    ".png": "image/png", ".jpeg": "image/jpeg", ".jpg": "image/jpeg",
}


def safe_filename(raw):
    name = PurePosixPath(raw.replace("\\", "/")).name
    name = re.sub(r"[^\w .-]", "_", name).strip(" .")
    if not name or len(name) > 140:
        raise HTTPException(422, "Nom de fichier invalide.")
    return name


def intake(filename, content):
    name = safe_filename(filename)
    suffix = PurePosixPath(name).suffix.lower()
    if not content or len(content) > MAX_FILE:
        raise HTTPException(422, "Taille de fichier interdite.")
    if suffix in (".docx", ".xlsx"):
        main = "word/document.xml" if suffix == ".docx" else "xl/workbook.xml"
        try:
            with ZipFile(BytesIO(content)) as file:
                files = file.infolist()
                valid = (main in file.namelist() and "[Content_Types].xml" in file.namelist()
                         and len(files) <= 1000 and sum(item.file_size for item in files) <= 40 * 1024 * 1024
                         and all(not item.flag_bits & 1 and not item.filename.startswith("/")
                                 and ".." not in PurePosixPath(item.filename.replace("\\", "/")).parts
                                 and not re.search(r"vbaProject|embeddings/|externalLinks/|activex/", item.filename, re.I)
                                 for item in files))
        except BadZipFile:
            valid = False
    else:
        magic = {".pdf": b"%PDF-", ".png": b"\x89PNG\r\n\x1a\n", ".jpg": b"\xff\xd8\xff", ".jpeg": b"\xff\xd8\xff"}
        valid = suffix in magic and content.startswith(magic[suffix])
    if not valid:
        raise HTTPException(422, "Format ou contenu de fichier invalide.")
    return name, _TYPES[suffix], sha256(content).hexdigest(), scan(content)


def scan(content):
    scanner = os.getenv("SOU9NA_BIDPREP_CLAMDSCAN")
    if not scanner:
        return "quarantined"
    try:
        with TemporaryDirectory(prefix="sou9na-vault-") as folder:
            path = Path(folder, "attachment")
            path.write_bytes(content)
            result = subprocess.run([scanner, "--no-summary", str(path)], timeout=20,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return "quarantined"
    if result.returncode == 1:
        raise HTTPException(422, "Fichier refusé par le contrôle de sécurité.")
    return "clean" if result.returncode == 0 else "quarantined"


def zip_entries(entries):
    output = BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name, body in entries:
            archive.writestr(name, body)
    return output.getvalue()


def pdf(title, lines):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.utils import simpleSplit
    from reportlab.pdfgen.canvas import Canvas

    output = BytesIO()
    writer = Canvas(output, pagesize=A4)
    writer.setTitle(title)
    y = 795
    for index, entry in enumerate([title, "", *lines]):
        face, size = ("Helvetica-Bold", 16) if not index else ("Helvetica", 10)
        writer.setFont(face, size)
        for line in simpleSplit(str(entry), face, size, 495) or [""]:
            if y < 48:
                writer.showPage()
                writer.setFont(face, size)
                y = 795
            writer.drawString(50, y, line)
            y -= 15
    writer.save()
    return output.getvalue()


def _office(main, media, body, extras=()):
    relationships = "http://schemas.openxmlformats.org/package/2006/relationships"
    parts = zip_entries([
        ("[Content_Types].xml", f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
         f'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
         f'<Default Extension="xml" ContentType="application/xml"/><Override PartName="/{main}" ContentType="{media}"/>'
         + ('<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' if extras else "")
         + "</Types>"),
        ("_rels/.rels", f'<Relationships xmlns="{relationships}"><Relationship Id="rId1" '
         f'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="{main}"/></Relationships>'),
        (main, body), *extras,
    ])
    return parts


def xml_text(value):
    return escape(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(value)))


def docx(lines):
    paragraphs = "".join(
        f'<w:p><w:r><w:t xml:space="preserve">{xml_text(line)}</w:t></w:r></w:p>' for line in lines
    )
    return _office("word/document.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
                   '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                   + paragraphs + "</w:body></w:document>")


def xlsx(rows):
    source = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    body = f'<workbook xmlns="{source}" xmlns:r="{rel}"><sheets><sheet name="Bordereau" sheetId="1" r:id="rId1"/></sheets></workbook>'
    table = "".join("<row>" + "".join(
        f'<c t="inlineStr"><is><t xml:space="preserve">{xml_text(value if value is not None else "")}</t></is></c>'
        for value in row
    ) + "</row>" for row in rows)
    return _office("xl/workbook.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml", body, (
        ("xl/_rels/workbook.xml.rels", f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
         f'<Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
        ("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{source}"><sheetData>{table}</sheetData></worksheet>'),
    ))


def spreadsheet_rows(content):
    """Read values only. Formula cells, macros and external workbooks are excluded."""
    def read(archive, name):
        raw = archive.read(name)
        if len(raw) > 3_000_000 or re.search(br"<!\s*(?:DOCTYPE|ENTITY)", raw, re.I):
            raise HTTPException(422, "Structure Excel non prise en charge.")
        return ElementTree.fromstring(raw)

    try:
        with ZipFile(BytesIO(content)) as archive:
            shared = []
            if "xl/sharedStrings.xml" in archive.namelist():
                shared = ["".join(node.text or "" for node in entry.findall(".//{*}t")) for entry in read(archive, "xl/sharedStrings.xml")]
            sheet=read(archive,"xl/worksheets/sheet1.xml")
            for index, item in enumerate(sheet.findall(".//{*}row")):
                if index > 500:
                    raise HTTPException(422,"Limite de 500 lignes Excel.")
                cells={}
                for fallback, cell in enumerate(item.findall("{*}c")):
                    if cell.find("{*}f") is not None:
                        continue
                    position=cell.get("r","")
                    letters=re.match(r"^[A-Z]+",position)
                    if letters:
                        column=0
                        for letter in letters[0]:
                            column=column*26+ord(letter)-ord("A")+1
                        column-=1
                    else:
                        column=fallback
                    if column>=25:
                        continue
                    value=cell.findtext("{*}v",default="")
                    if cell.get("t")=="inlineStr":
                        value="".join(node.text or "" for node in cell.findall(".//{*}t"))
                    elif cell.get("t")=="s":
                        value=shared[int(value)]
                    cells[column]=value.strip()[:600]
                if cells:
                    yield [cells.get(i,"") for i in range(max(cells)+1)]
    except (BadZipFile, KeyError, ValueError, IndexError, ElementTree.ParseError) as error:
        raise HTTPException(422,"Feuille Excel illisible.") from error
