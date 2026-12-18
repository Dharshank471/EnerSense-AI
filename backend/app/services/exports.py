from io import BytesIO
from xml.sax.saxutils import escape


def render(tables, kind):
    buffer = BytesIO()
    if kind == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        from openpyxl.utils import get_column_letter

        book = Workbook()
        book.remove(book.active)
        for name, rows in tables.items():
            sheet = book.create_sheet(name)
            sheet.freeze_panes = "A2"
            for row in rows:
                sheet.append(row)
                for cell in sheet[sheet.max_row]:
                    if isinstance(cell.value, str):
                        cell.data_type = "s"
            for c in sheet[1]:
                c.font = Font(color="FFFFFF", bold=True)
                c.fill = PatternFill("solid", fgColor="123657")
            for i, column in enumerate(zip(*rows), 1):
                sheet.column_dimensions[get_column_letter(i)].width = min(
                    60, max(len(str(v)) for v in column) + 5
                )
            sheet.auto_filter.ref = sheet.dimensions
        book.save(buffer)
    else:
        from reportlab.lib.pagesizes import landscape, A4
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib import colors
        from reportlab.platypus import (
            SimpleDocTemplate,
            Paragraph,
            LongTable,
            TableStyle,
            Spacer,
        )

        doc = SimpleDocTemplate(
            buffer,
            pagesize=landscape(A4),
            leftMargin=34,
            rightMargin=34,
            topMargin=32,
            bottomMargin=32,
            title="EnerSense AI operations",
        )
        styles = getSampleStyleSheet()
        body = ParagraphStyle(
            "body", fontSize=9, leading=12, textColor=colors.HexColor("#123657")
        )
        heading = ParagraphStyle(
            "column", parent=body, fontName="Helvetica-Bold", textColor=colors.white
        )
        story = [Paragraph("EnerSense AI  /  Operations report", styles["Title"])]
        for title, rows in tables.items():
            story.append(Paragraph(title, styles["Heading2"]))
            widths = (
                [50, 125, 110, 100, 125, 65, 90, 90]
                if len(rows[0]) == 8
                else [750 / len(rows[0])] * len(rows[0])
            )
            table = LongTable(
                [
                    [Paragraph(escape(str(v)), body if i else heading) for v in row]
                    for i, row in enumerate(rows)
                ],
                colWidths=widths,
                repeatRows=1,
            )
            table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#123657")),
                        (
                            "ROWBACKGROUNDS",
                            (0, 1),
                            (-1, -1),
                            [colors.HexColor("#eaf5fa"), colors.white],
                        ),
                        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ]
                )
            )
            story.extend([table, Spacer(1, 10)])
            if len(rows) == 1:
                story.append(Paragraph("No incidents recorded.", body))
        doc.build(story)
    return buffer.getvalue()
