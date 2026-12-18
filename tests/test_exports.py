from io import BytesIO
import re
from openpyxl import load_workbook
from backend.app.services.exports import render


def test_spreadsheet_text_and_paged_pdf():
    rows = [["Device", "Reading"], ["=1+1", 12.5]] + [
        [f"Room {i}", i] for i in range(120)
    ]
    tables = {"Measurements": rows}
    sheet = load_workbook(BytesIO(render(tables, "xlsx"))).active
    assert sheet["A2"].data_type == "s"
    assert sheet["B2"].value == 12.5
    pdf = render(tables, "pdf")
    assert len(re.findall(rb"/Type\s*/Page\b", pdf)) > 1
    assert pdf.rstrip().endswith(b"%%EOF")


def test_empty_incident_export():
    tables = {"Incidents": [["Name", "Alert"]]}
    assert render(tables, "pdf").startswith(b"%PDF")
    assert load_workbook(BytesIO(render(tables, "xlsx"))).active.max_row == 1
