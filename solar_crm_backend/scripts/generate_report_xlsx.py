import json, sys
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference

payload = json.load(sys.stdin)
wb = Workbook(); wb.remove(wb.active)
for name, rows in (payload.get('sheets') or {}).items():
    ws = wb.create_sheet(str(name)[:31])
    for row in rows or []: ws.append(row if isinstance(row, list) else [row])
charts = wb['Charts'] if 'Charts' in wb.sheetnames else None
if charts and charts.max_row >= 2 and charts.max_column >= 2:
    chart = BarChart(); chart.title = 'KPI comparison'; chart.y_axis.title = 'Value'; chart.x_axis.title = 'Metric'
    data = Reference(charts, min_col=2, min_row=1, max_row=charts.max_row)
    cats = Reference(charts, min_col=1, min_row=2, max_row=charts.max_row)
    chart.add_data(data, titles_from_data=True); chart.set_categories(cats); chart.height = 8; chart.width = 16
    charts.add_chart(chart, 'D2')
wb.save(payload['output'])
