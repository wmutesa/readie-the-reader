# Writes tests/fixtures/sample.pdf: two pages of plain text (Helvetica, plus one Courier line),
# no dependencies.
# Run: python3 tests/fixtures/make-sample-pdf.py
import os

# Each line is (font, size, text). F1 = Helvetica, F2 = Courier.
PAGES = [
    [
        ("F1", 14, "Energy is conserved in an isolated system."),
        ("F1", 14, "The quick brown fox jumps over the lazy dog."),
        ("F1", 14, "Momentum is not conserved when friction acts."),
    ],
    [
        ("F1", 14, "Second page: a force does work when it moves an object."),
        ("F1", 14, "Power is the rate at which work is done."),
        ("F2", 12, "code = x + y * z;"),
    ],
    [
        ("F1", 14, "Third page: impulse equals the change in momentum."),
    ],
]

def esc(s):
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

objects = []
def add(body):
    objects.append(body)
    return len(objects)

font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
courier = add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>")
pages_id = add("PLACEHOLDER")
page_ids = []
for lines in PAGES:
    stream = "BT 72 720 Td 20 TL\n" + "\n".join(f"/{f} {size} Tf ({esc(text)}) Tj T*" for f, size, text in lines) + "\nET"
    content = add(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
    page_ids.append(add(f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 {font} 0 R /F2 {courier} 0 R >> >> /Contents {content} 0 R >>"))
objects[pages_id - 1] = f"<< /Type /Pages /Kids [{' '.join(f'{p} 0 R' for p in page_ids)}] /Count {len(page_ids)} >>"
catalog = add(f"<< /Type /Catalog /Pages {pages_id} 0 R >>")

out = bytearray(b"%PDF-1.4\n")
offsets = []
for i, body in enumerate(objects, start=1):
    offsets.append(len(out))
    out += f"{i} 0 obj\n{body}\nendobj\n".encode("latin-1")
xref = len(out)
out += f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode()
for off in offsets:
    out += f"{off:010d} 00000 n \n".encode()
out += f"trailer\n<< /Size {len(objects)+1} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample.pdf")
with open(path, "wb") as f:
    f.write(out)
print("wrote", path, len(out), "bytes")
