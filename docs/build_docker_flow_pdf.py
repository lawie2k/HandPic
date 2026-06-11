from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    ListFlowable,
    ListItem,
    PageBreak,
    PageTemplate,
    Paragraph,
    Preformatted,
    Spacer,
    Table,
    TableStyle,
)


OUTPUT = "docs/docker-flow-explanation.pdf"


def make_styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "TitleCustom",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=24,
            leading=29,
            textColor=colors.HexColor("#0B2545"),
            alignment=TA_LEFT,
            spaceAfter=4,
        ),
        "subtitle": ParagraphStyle(
            "SubtitleCustom",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=10.5,
            leading=14,
            textColor=colors.HexColor("#555555"),
            spaceAfter=14,
        ),
        "h1": ParagraphStyle(
            "Heading1Custom",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=18,
            textColor=colors.HexColor("#2E74B5"),
            spaceBefore=12,
            spaceAfter=6,
        ),
        "h2": ParagraphStyle(
            "Heading2Custom",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=15,
            textColor=colors.HexColor("#1F4D78"),
            spaceBefore=8,
            spaceAfter=4,
        ),
        "body": ParagraphStyle(
            "BodyCustom",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=10.3,
            leading=14,
            textColor=colors.HexColor("#222222"),
            spaceAfter=7,
        ),
        "small": ParagraphStyle(
            "SmallCustom",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=8.8,
            leading=11,
            textColor=colors.HexColor("#222222"),
        ),
        "code": ParagraphStyle(
            "CodeCustom",
            parent=base["Code"],
            fontName="Courier",
            fontSize=8.8,
            leading=11,
            textColor=colors.HexColor("#222222"),
            backColor=colors.HexColor("#F4F6F9"),
            borderColor=colors.HexColor("#DADCE0"),
            borderWidth=0.5,
            borderPadding=7,
            leftIndent=0,
            spaceBefore=3,
            spaceAfter=8,
        ),
    }


def para(text, styles, key="body"):
    return Paragraph(text, styles[key])


def bullets(items, styles):
    return ListFlowable(
        [ListItem(Paragraph(item, styles["body"]), leftIndent=12) for item in items],
        bulletType="bullet",
        start="circle",
        leftIndent=18,
        bulletFontName="Helvetica",
        bulletFontSize=8,
        spaceAfter=5,
    )


def numbers(items, styles):
    return ListFlowable(
        [ListItem(Paragraph(item, styles["body"]), leftIndent=12) for item in items],
        bulletType="1",
        leftIndent=18,
        bulletFontName="Helvetica",
        bulletFontSize=9,
        spaceAfter=5,
    )


def code(text, styles):
    return Preformatted(text, styles["code"], maxLineLength=95)


def table(data, widths, styles):
    converted = []
    for row_index, row in enumerate(data):
        converted.append(
            [
                Paragraph(str(cell), styles["small"] if row_index else ParagraphStyle(
                    "HeaderSmall",
                    parent=styles["small"],
                    fontName="Helvetica-Bold",
                    textColor=colors.HexColor("#0B2545"),
                ))
                for cell in row
            ]
        )
    t = Table(converted, colWidths=widths, hAlign="LEFT", repeatRows=1)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EEF5")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#0B2545")),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#C8D2DE")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return t


def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#666666"))
    canvas.drawCentredString(
        LETTER[0] / 2,
        0.42 * inch,
        f"Gesture Picture Web App - Docker flow reference - page {doc.page}",
    )
    canvas.restoreState()


def build():
    styles = make_styles()
    doc = BaseDocTemplate(
        OUTPUT,
        pagesize=LETTER,
        leftMargin=0.72 * inch,
        rightMargin=0.72 * inch,
        topMargin=0.68 * inch,
        bottomMargin=0.68 * inch,
        title="Docker Flow Explanation",
        author="Codex",
    )
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="normal")
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=footer)])

    story = [
        Paragraph("Docker Flow Explanation", styles["title"]),
        Paragraph(
            "Gesture Picture Web App - how Docker Compose builds, starts, connects, and persists the stack.",
            styles["subtitle"],
        ),
        Paragraph("Big Picture", styles["h1"]),
        para(
            "This project runs as a small full-stack Docker Compose system. Docker Compose reads docker-compose.yml, builds the custom app images, creates a shared private network, starts MySQL, waits for it to become healthy, then starts the API and frontend containers.",
            styles,
        ),
        code(
            "Browser\n"
            "  -> http://localhost:8080\n"
            "  -> frontend container (Nginx, port 80)\n"
            "  -> /api requests proxied to http://api:3001/api\n"
            "  -> api container (Express, port 3001)\n"
            "  -> mysql container (MySQL, port 3306 inside Docker)\n"
            "  -> mysql_data volume keeps database files",
            styles,
        ),
        Paragraph("The Three Containers", styles["h1"]),
        table(
            [
                ["Part", "What it does"],
                [
                    "mysql",
                    "Uses the official mysql:8.0 image. It creates the school_db database, initializes tables from server/database/schema.sql, exposes MySQL to your Mac at localhost:3307, and stores data in the mysql_data Docker volume.",
                ],
                [
                    "api",
                    "Builds from server/Dockerfile. It runs Node.js and Express on port 3001, connects to MySQL using DB_HOST=mysql, and serves routes such as /api/health, /api/users, /api/sessions, and /api/images.",
                ],
                [
                    "frontend",
                    "Builds from HandPic/Dockerfile. It compiles the React/Vite app, copies the static build into Nginx, serves the app on localhost:8080, and proxies /api traffic to the api container.",
                ],
            ],
            [1.25 * inch, 5.0 * inch],
            styles,
        ),
        Spacer(1, 8),
        Paragraph("What Happens When You Run docker compose up --build", styles["h1"]),
        numbers(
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
            styles,
        ),
        Paragraph("Ports: Host vs Container", styles["h1"]),
        para(
            "Port mappings expose container services to your computer. Inside Docker, containers use their internal ports and service names. From your browser or local tools, you use localhost and the host-side ports.",
            styles,
        ),
        table(
            [
                ["Service", "Host URL/Port", "Container Port", "Notes"],
                ["frontend", "localhost:8080", "80", "Browser entry point for the app."],
                ["api", "localhost:3001", "3001", "Direct API access for testing."],
                ["mysql", "localhost:3307", "3306", "Avoids conflict with local MySQL on 3306."],
            ],
            [1.15 * inch, 1.55 * inch, 1.25 * inch, 2.3 * inch],
            styles,
        ),
        PageBreak(),
        Paragraph("Request Flow in the Running App", styles["h1"]),
        numbers(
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
            styles,
        ),
        Paragraph("Database Persistence and Reset", styles["h1"]),
        bullets(
            [
                "mysql_data stores /var/lib/mysql, so users, sessions, and captured images survive container restarts.",
                "docker compose down stops and removes containers, but the mysql_data volume remains.",
                "docker compose down -v removes the volume too, giving you a fresh database on the next startup.",
                "The schema file in /docker-entrypoint-initdb.d runs only when MySQL starts with an empty data directory.",
            ],
            styles,
        ),
        Paragraph("Environment Variables", styles["h1"]),
        para(
            "The root .env file can provide DB_PASSWORD. Compose uses it for both MYSQL_ROOT_PASSWORD in MySQL and DB_PASSWORD in the API. If DB_PASSWORD is missing, docker-compose.yml falls back to handpic_secret.",
            styles,
        ),
        code(
            "API environment inside Docker:\n"
            "PORT=3001\n"
            "DB_HOST=mysql\n"
            "DB_PORT=3306\n"
            "DB_USER=root\n"
            "DB_NAME=school_db",
            styles,
        ),
        Paragraph("Dockerfiles in Plain English", styles["h1"]),
        Paragraph("server/Dockerfile", styles["h2"]),
        bullets(
            [
                "Starts from node:22-alpine.",
                "Uses /app as the working directory.",
                "Copies package files and installs production dependencies only.",
                "Copies server/src into the image.",
                "Exposes port 3001 and runs node src/index.js.",
            ],
            styles,
        ),
        Paragraph("HandPic/Dockerfile", styles["h2"]),
        bullets(
            [
                "Uses a two-stage build.",
                "Stage 1 uses node:22-alpine to install dependencies and run npm run build.",
                "Stage 2 uses nginx:alpine, copies the built dist folder into Nginx, and copies HandPic/nginx.conf.",
                "The final image is smaller because it contains Nginx and static files, not the full Node build environment.",
            ],
            styles,
        ),
        Paragraph("Useful Commands", styles["h1"]),
        code(
            "docker compose up --build      # build images and start everything\n"
            "docker compose up -d --build   # same, but in the background\n"
            "docker compose logs -f         # follow logs from all services\n"
            "docker compose down            # stop and remove containers\n"
            "docker compose down -v         # also delete the MySQL volume / fresh DB",
            styles,
        ),
        Paragraph("Quick Troubleshooting Map", styles["h1"]),
        table(
            [
                ["Symptom", "What to check"],
                [
                    "Frontend opens but API fails",
                    "Check docker compose logs api and try http://localhost:3001/api/health. The API exits if it cannot connect to MySQL.",
                ],
                [
                    "Database connection failed",
                    "Confirm the mysql container is healthy and DB_PASSWORD matches between MySQL and the API environment.",
                ],
                [
                    "Old data still appears",
                    "That is expected because mysql_data persists. Use docker compose down -v only when you intentionally want to erase the database.",
                ],
                [
                    "Camera does not work",
                    "Browsers require permission and a secure context. localhost is accepted for development.",
                ],
            ],
            [1.75 * inch, 4.5 * inch],
            styles,
        ),
    ]

    doc.build(story)


if __name__ == "__main__":
    build()
