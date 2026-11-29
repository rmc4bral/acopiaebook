"""Genera los libros de muestra (PDF + portada) en sql/demo/. Textos originales de Acopia."""
import json, os, random
from reportlab.lib.pagesizes import A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'sql', 'demo')
os.makedirs(OUT, exist_ok=True)
F = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Serif', F + 'DejaVuSerif.ttf'))
pdfmetrics.registerFont(TTFont('SerifI', F + 'DejaVuSerif-Italic.ttf'))
pdfmetrics.registerFont(TTFont('Sans', F + 'DejaVuSans.ttf'))

BOOKS = [
    {
        'slug': 'manual-de-lectura-lenta', 'title': 'Manual de lectura lenta', 'subtitle': 'Ensayos breves sobre leer sin apuro',
        'author': 'Inés Aranda', 'category': 'Ensayo', 'language': 'Español', 'published_at': '2025-03-14', 'publisher': 'Acopia Ediciones',
        'keywords': 'lectura,hábitos,atención,ensayo', 'price': 4900, 'featured': 1, 'colors': ((255, 79, 59), (123, 97, 255)),
        'description': 'Una serie de ensayos cortos sobre el arte de leer despacio: subrayar, volver atrás, copiar una frase en el margen y dejar que un libro nos cambie el ritmo del día.',
        'chapters': [
            ('Leer es quedarse', [
                'Hay libros que se leen como quien cruza una plaza: rápido, mirando el reloj, sin registrar los árboles. Y hay libros que piden lo contrario, que uno se siente en un banco y deje pasar la tarde. Este manual trata de esos segundos libros, y de la costumbre, cada vez más rara, de quedarse.',
                'Leer despacio no significa leer poco. Significa aceptar que una página puede tener más de una lectura, que una frase subrayada hoy dirá otra cosa dentro de diez años, y que el apuro es casi siempre enemigo de la comprensión.',
                'Quien lee despacio se permite volver. Vuelve al párrafo anterior porque algo no cerró, vuelve al capítulo uno porque un personaje reaparece, vuelve al libro entero años después para descubrir que el libro sigue igual y el que cambió fue uno.',
                'La primera regla, entonces, es sencilla: no hay que terminar un libro para haberlo leído. Hay que haberlo habitado.',
            ]),
            ('El subrayado como conversación', [
                'Subrayar es contestarle al autor. Una línea debajo de una oración es una forma de decir: esto me importa, esto lo quiero recordar, esto no lo entiendo todavía.',
                'Los mejores subrayados no son los más abundantes. Un libro marcado de punta a punta es un libro en el que no se eligió nada. Conviene subrayar poco y anotar al costado por qué.',
                'Con el tiempo, los subrayados forman un mapa. Al releerlos uno encuentra el recorrido de su propia atención: qué le preocupaba aquel invierno, qué frase lo acompañó en una mudanza, qué idea parecía revolucionaria y hoy resulta obvia.',
                'Compartir una frase subrayada es invitar a otro a entrar en esa conversación. Por eso una cita bien elegida vale más que un resumen.',
            ]),
            ('El ritmo del día', [
                'La lectura lenta necesita un lugar en la agenda. No hace falta mucho: veinte minutos a la misma hora alcanzan para que el libro deje de ser una tarea pendiente y se convierta en una cita.',
                'Un recordatorio diario parece algo menor, pero es la diferencia entre el libro que se abandona en la mesa de luz y el que se termina con gusto.',
                'Leer a la misma hora también ordena el pensamiento. El cerebro aprende que ese momento es para otra cosa: para la atención sostenida, para la frase larga, para el silencio.',
                'Al final, leer despacio es una forma de cuidado. Cuidar el tiempo propio, cuidar las palabras de otro, cuidar la memoria de lo que uno fue leyendo a lo largo de la vida.',
            ]),
        ],
    },
    {
        'slug': 'cartografia-del-viento', 'title': 'Cartografía del viento', 'subtitle': 'Relatos',
        'author': 'Tomás Lerena', 'category': 'Narrativa', 'language': 'Español', 'published_at': '2024-09-02', 'publisher': 'Acopia Ediciones',
        'keywords': 'relatos,llanura,viaje,memoria', 'price': 6200, 'featured': 1, 'colors': ((61, 220, 151), (20, 40, 80)),
        'description': 'Relatos que suceden donde el horizonte es una línea recta: estaciones abandonadas, caminos de tierra y personajes que aprenden a leer el viento.',
        'chapters': [
            ('La estación', [
                'El tren dejó de pasar el mismo año en que mi abuelo dejó de dar cuerda al reloj de la cocina. Nadie relacionó una cosa con la otra, pero en casa el tiempo se volvió distinto: se medía por las lluvias y por el color del trigo.',
                'La estación quedó en pie, con su cartel descascarado y un banco de madera que nadie se animó a llevarse. Los chicos íbamos a sentarnos ahí a esperar un tren que sabíamos que no iba a venir.',
                'Esperar sin esperanza es un ejercicio extraño. Uno aprende a mirar lo que hay: la vía oxidada, las golondrinas, la línea del horizonte que tiembla con el calor de la siesta.',
            ]),
            ('El que sabía leer el viento', [
                'Don Ruiz decía que el viento escribía. Que cada ráfaga traía una noticia y que bastaba con prestar atención para saber si iba a llover, si alguien venía por el camino o si se había muerto un caballo en el campo de al lado.',
                'Nunca supimos si era cierto. Pero cuando él anunciaba tormenta, las madres entraban la ropa y los hombres cerraban los galpones, y casi siempre llovía.',
                'Cuando se murió, alguien dijo que el viento iba a quedarse sin lector. Desde entonces sopla igual, pero nadie lo entiende.',
            ]),
        ],
    },
    {
        'slug': 'pequena-guia-de-estrellas', 'title': 'Pequeña guía de estrellas', 'subtitle': 'Para mirar el cielo desde el campo',
        'author': 'Clara Vidal', 'category': 'Divulgación', 'language': 'Español', 'published_at': '2023-06-21', 'publisher': 'Acopia Ediciones',
        'keywords': 'astronomía,cielo,naturaleza,divulgación', 'price': 0, 'featured': 0, 'colors': ((40, 50, 140), (230, 200, 120)),
        'description': 'Una guía breve y gratuita para reconocer constelaciones del hemisferio sur a simple vista, sin telescopio y sin apuro.',
        'chapters': [
            ('Antes de mirar', [
                'Para ver estrellas hace falta, sobre todo, oscuridad. Alejarse unos kilómetros de las luces de un pueblo cambia por completo el cielo: donde antes había diez puntos aparecen cientos.',
                'Los ojos tardan alrededor de veinte minutos en acostumbrarse a la noche. Conviene no mirar el celular en ese tiempo, o usarlo con el brillo al mínimo.',
            ]),
            ('La Cruz del Sur', [
                'Es la constelación más famosa del hemisferio sur y aparece en varias banderas. Cuatro estrellas brillantes forman una cruz algo torcida, acompañada por una quinta más pequeña.',
                'Prolongando cuatro veces y media el eje largo de la cruz se llega, aproximadamente, al polo sur celeste: el punto alrededor del cual parece girar todo el cielo durante la noche.',
                'Mirar ese giro durante una hora es una de las experiencias más sencillas y más sorprendentes que puede ofrecer el campo.',
            ]),
        ],
    },
]


def make_pdf(b):
    path = os.path.join(OUT, b['slug'] + '.pdf')
    body = ParagraphStyle('b', fontName='Serif', fontSize=11, leading=17, spaceAfter=9, firstLineIndent=14)
    h = ParagraphStyle('h', fontName='Serif', fontSize=20, leading=26, spaceAfter=22)
    t = ParagraphStyle('t', fontName='Serif', fontSize=28, leading=34, spaceAfter=10)
    s = ParagraphStyle('s', fontName='SerifI', fontSize=12, leading=16, spaceAfter=40)
    a = ParagraphStyle('a', fontName='Sans', fontSize=9, leading=12, textColor='#666666')
    story = [Spacer(1, 50 * mm), Paragraph(b['title'], t), Paragraph(b['subtitle'], s), Paragraph(b['author'].upper(), a), PageBreak()]
    for i, (title, pars) in enumerate(b['chapters']):
        story += [Spacer(1, 18 * mm), Paragraph(title, h)] + [Paragraph(p, body) for p in pars]
        if i < len(b['chapters']) - 1:
            story.append(PageBreak())
    story += [PageBreak(), Spacer(1, 70 * mm), Paragraph('Edición de muestra distribuida por Acopia.', a)]

    def foot(c, d):
        c.setFont('Sans', 8); c.setFillGray(0.55)
        c.drawCentredString(A5[0] / 2, 10 * mm, str(d.page))
    doc = SimpleDocTemplate(path, pagesize=A5, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=20 * mm, title=b['title'], author=b['author'])
    doc.build(story, onFirstPage=lambda c, d: None, onLaterPages=foot)
    from pypdf import PdfReader
    return len(PdfReader(path).pages)


def make_cover(b):
    W, H = 800, 1200
    c1, c2 = b['colors']
    img = Image.new('RGB', (W, H), (14, 13, 18))
    glow = Image.new('RGB', (W, H), (0, 0, 0))
    d = ImageDraw.Draw(glow)
    random.seed(b['slug'])
    for col, (cx, cy, r) in ((c1, (W * .25, H * .35, 520)), (c2, (W * .85, H * .7, 560))):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
    glow = glow.filter(ImageFilter.GaussianBlur(170))
    img = Image.blend(img, glow, .85)
    noise = Image.effect_noise((W, H), 22).convert('RGB')
    img = Image.blend(img, noise, .06)
    dr = ImageDraw.Draw(img)
    big = ImageFont.truetype(F + 'DejaVuSerif.ttf', 74)
    small = ImageFont.truetype(F + 'DejaVuSans.ttf', 26)
    y = 140
    words, line, lines = b['title'].split(), '', []
    for w in words:
        if dr.textlength((line + ' ' + w).strip(), font=big) > W - 140:
            lines.append(line); line = w
        else:
            line = (line + ' ' + w).strip()
    lines.append(line)
    for ln in lines:
        dr.text((70, y), ln, font=big, fill=(245, 241, 234)); y += 92
    dr.text((70, H - 120), b['author'].upper(), font=small, fill=(245, 241, 234))
    path = os.path.join(OUT, b['slug'] + '.jpg')
    img.save(path, quality=86)


meta = []
for b in BOOKS:
    pages = make_pdf(b)
    make_cover(b)
    meta.append({k: b[k] for k in ('slug', 'title', 'subtitle', 'author', 'category', 'language', 'published_at', 'publisher', 'keywords', 'price', 'featured', 'description')}
                | {'pages': pages, 'pdf': b['slug'] + '.pdf', 'cover': b['slug'] + '.jpg'})
json.dump(meta, open(os.path.join(OUT, 'books.json'), 'w'), ensure_ascii=False, indent=1)
print('ok', [m['pages'] for m in meta])
