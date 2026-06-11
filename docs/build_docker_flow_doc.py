from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


OUTPUT = "docs/docker-flow-explanation.docx"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for m, v in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_width(table, widths):
    table.autofit = False
    for row in table.rows:
        for i, width in enumerate(widths):
            row.cells[i].width = width
            set_cell_margins(row.cells[i])
            row.cells[i].vertical_alignment = WD_ALIGN_VERTICAL.CENTER


def style_text(paragraph, font_name="Calibri", size=11, color="222222", bold=False):
    for run in paragraph.runs:
        run.font.name = font_name
        run._element.rPr.rFonts.set(qn("w:eastAsia"), font_name)
        run.font.size = Pt(size)
        run.font.color.rgb = RGBColor.from_string(color)
        run.font.bold = bold


def add_para(doc, text="", style=None, size=11, color="222222", bold=False, space_after=6):
    p = doc.add_paragraph(text, style=style)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.15
    style_text(p, size=size, color=color, bold=bold)
    return p


def add_heading(doc, text, level=1):
    style = f"Heading {level}"
    p = doc.add_paragraph(text, style=style)
    p.paragraph_format.space_before = Pt(14 if level == 1 else 10)
    p.paragraph_format.space_after = Pt(6)
    color = "2E74B5" if level < 3 else "1F4D78"
    size = 16 if level == 1 else 13 if level == 2 else 12
    style_text(p, size=size, color=color, bold=True)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.add_run(item)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.15
        style_text(p)


def add_numbers(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Number")
        p.add_run(item)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.15
        style_text(p)


def add_code(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    for line in text.splitlines():
        run = p.add_run(line)
        run.font.name = "Consolas"
        run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
        run.font.size = Pt(9.5)
        run.font.color.rgb = RGBColor.from_string("222222")
        p.add_run("\n")
    return p


def add_key_value_table(doc, rows):
    table = doc.add_table(rows=1, cols=2)
    table.style = "Table Grid"
    set_table_width(table, [Inches(1.65), Inches(4.85)])
    hdr = table.rows[0].cells
    hdr[0].text = "Part"
    hdr[1].text = "What it does"
    for cell in hdr:
        set_cell_shading(cell, "E8EEF5")
        style_text(cell.paragraphs[0], bold=True)
    for left, right in rows:
        cells = table.add_row().cells
        cells[0].text = left
        cells[1].text = right
        style_text(cells[0].paragraphs[0], bold=True)
        style_text(cells[1].paragraphs[0])
    return table


def build():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.8)
    section.bottom_margin = Inches(0.8)
    section.left_margin = Inches(0.85)
    section.right_margin = Inches(0.85)

    styles = doc.styles
    styles["Normal"].font.name = "Calibri"
    styles["Normal"].font.size = Pt(11)

    title = doc.add_paragraph()
    title.paragraph_format.space_after = Pt(3)
    title_run = title.add_run("Docker Flow Explanation")
    title_run.font.name = "Calibri"
    title_run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    title_run.font.size = Pt(24)
    title_run.font.bold = True
    title_run.font.color.rgb = RGBColor.from_string("0B2545")

    subtitle = add_para(
        doc,
        "Gesture Picture Web App - how Docker Compose builds, starts, connects, and persists the stack.",
        size=11,
        color="555555",
        space_after=14,
    )
    subtitle.alignment = WD_ALIGN_PARAGRAPH.LEFT

    add_heading(doc, "Big Picture", 1)
    add_para(
        doc,
        "This project runs as a small full-stack Docker Compose system. Docker Compose reads docker-compose.yml, builds the custom app images, creates a shared private network, starts MySQL, waits for it to become healthy, then starts the API and frontend containers.",
    )
    add_code(
        doc,
        "Browser\n"
        "  -> http://localhost:8080\n"
        "  -> frontend container (Nginx, port 80)\n"
        "  -> /api requests proxied to http://api:3001/api\n"
        "  -> api container (Express, port 3001)\n"
        "  -> mysql container (MySQL, port 3306 inside Docker)\n"
        "  -> mysql_data volume keeps database files",
    )

    add_heading(doc, "The Three Containers", 1)
    add_key_value_table(
        doc,
        [
            (
                "mysql",
                "Uses the official mysql:8.0 image. It creates the school_db database, initializes tables from server/database/schema.sql, exposes MySQL to your Mac at localhost:3307, and stores data in the mysql_data Docker volume.",
            ),
            (
                "api",
                "Builds from server/Dockerfile. It runs Node.js and Express on port 3001, connects to MySQL using DB_HOST=mysql, and serves routes such as /api/health, /api/users, /api/sessions, and /api/images.",
            ),
            (
                "frontend",
                "Builds from HandPic/Dockerfile. It compiles the React/Vite app, copies the static build into Nginx, serves the app on localhost:8080, and proxies /api traffic to the api container.",
            ),
        ],
    )

    add_heading(doc, "What Happens When You Run docker compose up --build", 1)
    add_numbers(
        doc,
        [
            "Compose reads docker-compose.yml and sees three services: mysql, api, and frontend.",
            "It builds the api image from ./server/Dockerfile and the frontend image from ./HandPic/Dockerfile.",
            "It creates a private Docker network so containers can find each other by service name, such as api and mysql.",
            "It creates or reuses the mysql_data volume for database persistence.",
            "The mysql container starts first. On the first fresh volume, MySQL runs server/database/schema.sql from /docker-entrypoint-initdb.d/01-schema.sql.",
            "The mysql healthcheck runs mysqladmin ping until MySQL is ready.",
            "The api container starts only after mysql is healthy because depends_on waits for service_healthy.",
            "The frontend container starts and Nginx begins serving the React build on container port 80.",
        ],
    )

    add_heading(doc, "Ports: Host vs Container", 1)
    add_para(
        doc,
        "Port mappings expose container services to your computer. Inside Docker, containers use their internal ports and service names. From your browser or local tools, you use localhost and the host-side ports.",
    )
    table = doc.add_table(rows=1, cols=4)
    table.style = "Table Grid"
    set_table_width(table, [Inches(1.35), Inches(1.45), Inches(1.45), Inches(2.25)])
    hdr = table.rows[0].cells
    for i, label in enumerate(["Service", "Host URL/Port", "Container Port", "Notes"]):
        hdr[i].text = label
        set_cell_shading(hdr[i], "E8EEF5")
        style_text(hdr[i].paragraphs[0], bold=True)
    for row in [
        ("frontend", "localhost:8080", "80", "Browser entry point for the app."),
        ("api", "localhost:3001", "3001", "Direct API access for testing."),
        ("mysql", "localhost:3307", "3306", "Avoids conflict with local MySQL on 3306."),
    ]:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = value
            style_text(cells[i].paragraphs[0])

    add_heading(doc, "Request Flow in the Running App", 1)
    add_numbers(
        doc,
        [
            "The user opens http://localhost:8080 in the browser.",
            "Nginx serves the compiled React app from /usr/share/nginx/html.",
            "The frontend API helper uses VITE_API_URL when provided, otherwise it defaults to /api.",
            "When the app calls /api/users/login or /api/images, the browser sends that request to the frontend origin on localhost:8080.",
            "Nginx sees the /api/ path and proxies it to http://api:3001/api/ inside Docker.",
            "Express receives the request, validates the input, and runs SQL queries through mysql2.",
            "The API connects to MySQL at host mysql, port 3306, database school_db.",
            "MySQL returns rows, Express sends JSON back, and Nginx passes the response to the browser.",
        ],
    )

    add_heading(doc, "Database Persistence and Reset", 1)
    add_bullets(
        doc,
        [
            "mysql_data stores /var/lib/mysql, so users, sessions, and captured images survive container restarts.",
            "docker compose down stops and removes containers, but the mysql_data volume remains.",
            "docker compose down -v removes the volume too, giving you a fresh database on the next startup.",
            "The schema file in /docker-entrypoint-initdb.d runs only when MySQL starts with an empty data directory.",
        ],
    )

    add_heading(doc, "Environment Variables", 1)
    add_para(
        doc,
        "The root .env file can provide DB_PASSWORD. Compose uses it for both MYSQL_ROOT_PASSWORD in MySQL and DB_PASSWORD in the API. If DB_PASSWORD is missing, docker-compose.yml falls back to handpic_secret.",
    )
    add_code(
        doc,
        "API environment inside Docker:\n"
        "PORT=3001\n"
        "DB_HOST=mysql\n"
        "DB_PORT=3306\n"
        "DB_USER=root\n"
        "DB_NAME=school_db",
    )

    doc.add_section(WD_SECTION.NEW_PAGE)
    add_heading(doc, "Dockerfiles in Plain English", 1)
    add_heading(doc, "server/Dockerfile", 2)
    add_bullets(
        doc,
        [
            "Starts from node:22-alpine.",
            "Uses /app as the working directory.",
            "Copies package files and installs production dependencies only.",
            "Copies server/src into the image.",
            "Exposes port 3001 and runs node src/index.js.",
        ],
    )
    add_heading(doc, "HandPic/Dockerfile", 2)
    add_bullets(
        doc,
        [
            "Uses a two-stage build.",
            "Stage 1 uses node:22-alpine to install dependencies and run npm run build.",
            "Stage 2 uses nginx:alpine, copies the built dist folder into Nginx, and copies HandPic/nginx.conf.",
            "The final image is smaller because it contains Nginx and static files, not the full Node build environment.",
        ],
    )

    add_heading(doc, "Useful Commands", 1)
    add_code(
        doc,
        "docker compose up --build      # build images and start everything\n"
        "docker compose up -d --build   # same, but in the background\n"
        "docker compose logs -f         # follow logs from all services\n"
        "docker compose down            # stop and remove containers\n"
        "docker compose down -v         # also delete the MySQL volume / fresh DB",
    )

    add_heading(doc, "Quick Troubleshooting Map", 1)
    add_key_value_table(
        doc,
        [
            (
                "Frontend opens but API fails",
                "Check docker compose logs api and try http://localhost:3001/api/health. The API exits if it cannot connect to MySQL.",
            ),
            (
                "Database connection failed",
                "Confirm the mysql container is healthy and DB_PASSWORD matches between MySQL and the API environment.",
            ),
            (
                "Old data still appears",
                "That is expected because mysql_data persists. Use docker compose down -v only when you intentionally want to erase the database.",
            ),
            (
                "Camera does not work",
                "Browsers require permission and a secure context. localhost is accepted for development.",
            ),
        ],
    )

    footer = doc.sections[0].footer.paragraphs[0]
    footer.text = "Gesture Picture Web App - Docker flow reference"
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    style_text(footer, size=9, color="666666")

    doc.save(OUTPUT)


if __name__ == "__main__":
    build()
