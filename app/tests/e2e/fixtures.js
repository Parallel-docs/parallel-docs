// Documentos sintéticos generados al vuelo. No sustituyen a las pruebas con normas reales.
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { Document, Packer, Paragraph, HeadingLevel } from 'docx';

const ARTICULOS = [
  [
    'Artículo 1. Objeto',
    'La presente norma establece los requisitos de formación del personal de conducción.',
  ],
  ['Artículo 2. Definiciones', 'Se entiende por habilitación la autorización documentada para conducir.'],
  ['Artículo 3. Requisitos de acceso', 'Será necesario disponer de la licencia de conducción en vigor.'],
  [
    'Artículo 5. Conocimiento de línea',
    'El maquinista acreditará el conocimiento de la línea en ambos sentidos.',
  ],
];

export async function pdfDePrueba() {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const grupo of [ARTICULOS.slice(0, 2), ARTICULOS.slice(2)]) {
    const page = pdf.addPage([595, 842]);
    let y = 780;
    for (const [titulo, texto] of grupo) {
      page.drawText(titulo, { x: 60, y, size: 14, font: negrita });
      page.drawText(texto, { x: 60, y: y - 24, size: 11, font: normal });
      y -= 90;
    }
  }
  return Buffer.from(await pdf.save());
}

export async function docxDePrueba() {
  const children = [new Paragraph({ text: 'Norma de prueba', heading: HeadingLevel.HEADING_1 })];
  for (const [titulo, texto] of ARTICULOS) {
    children.push(new Paragraph({ text: titulo, heading: HeadingLevel.HEADING_3 }), new Paragraph(texto));
  }
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}
