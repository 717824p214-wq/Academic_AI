import { jsPDF } from 'jspdf';
import { GeneratedContent, MCQQuestion, AssessmentQuestion } from '../types/content';

export class PdfGeneratorService {
  /**
   * Helper to add a clean academic header to each page or the first page.
   */
  private addAcademicHeader(
    doc: jsPDF,
    title: string,
    subtitle: string,
    metaFields: { label: string; value: string }[],
    institutionName = 'EDUGEN ACADEMIC CURRICULUM SYSTEM'
  ): number {
    const pageWidth = doc.internal.pageSize.getWidth();
    let y = 16;

    // Institution Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59); // neutral-800
    doc.text(institutionName.toUpperCase(), pageWidth / 2, y, { align: 'center' });

    y += 6;
    // Document Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42); // neutral-900
    doc.text(title.toUpperCase(), pageWidth / 2, y, { align: 'center' });

    y += 5;
    // Subtitle (Course details)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105); // neutral-600
    doc.text(subtitle, pageWidth / 2, y, { align: 'center' });

    y += 5;
    // Meta bar
    const metaText = metaFields
      .filter(m => Boolean(m.value))
      .map(m => `${m.label}: ${m.value}`)
      .join('   |   ');
    if (metaText) {
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(metaText, pageWidth / 2, y, { align: 'center' });
      y += 4;
    }

    // Horizontal divider
    y += 2;
    doc.setDrawColor(203, 213, 225); // neutral-300
    doc.setLineWidth(0.5);
    doc.line(16, y, pageWidth - 16, y);
    y += 7;

    return y;
  }

  /**
   * Helper to check and handle page overflows with footer page numbering.
   */
  private checkPageBreak(doc: jsPDF, currentY: number, neededHeight: number): number {
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 16;
    if (currentY + neededHeight > pageHeight - margin) {
      doc.addPage();
      return margin + 4;
    }
    return currentY;
  }

  /**
   * Adds page numbering to all pages in the PDF document.
   */
  private addPageFooters(doc: jsPDF, footerText?: string): void {
    const totalPages = doc.getNumberOfPages();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184); // slate-400

      // Thin divider above footer
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(16, pageHeight - 12, pageWidth - 16, pageHeight - 12);

      const label = footerText || 'EduGen Academic Evaluation System';
      doc.text(label, 16, pageHeight - 7);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - 16, pageHeight - 7, { align: 'right' });
    }
  }

  /**
   * 1. DOWNLOAD QUESTIONS PDF (MCQ)
   * Must contain ONLY the question paper:
   * - Institution name
   * - Course Code & Title, Unit, Topic, Content Title
   * - Instructions
   * - Questions & Options
   * - Marks
   * MUST NOT CONTAIN: Correct Answer, Answer Key, Correct indicator, or Explanations!
   */
  downloadMCQQuestionsPDF(
    content: GeneratedContent,
    institutionName = 'Department of Computer Science & Engineering'
  ): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 32; // 16mm margins each side

    const meta = [
      { label: 'Course', value: `${content.courseCode} · ${content.courseTitle}` },
      { label: 'Unit', value: content.unitTitle || '' },
      { label: 'Topic', value: content.topicTitle || '' },
      { label: 'Total Questions', value: String(content.content.questions?.length || 0) },
      { label: 'Max Marks', value: `${content.content.questions?.length || 0} Marks` },
    ];

    let y = this.addAcademicHeader(
      doc,
      'EXAMINATION QUESTION PAPER',
      content.title,
      meta,
      institutionName
    );

    // Instructions Box
    doc.setFillColor(248, 250, 252); // slate-50
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(16, y, maxWidth, 13, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('GENERAL INSTRUCTIONS:', 20, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      '1. Choose the single best answer for each question. 2. Each question carries 1 mark. 3. There is no negative marking.',
      20,
      y + 9.5
    );

    y += 18;

    // Questions List
    const questions = content.content.questions || [];
    const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F'];

    questions.forEach((q, idx) => {
      // Measure question height
      const qNumText = `${idx + 1}. `;
      const marksText = ` [${q.marks || 1} Mark]`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      const questionLines = doc.splitTextToSize(`${qNumText}${q.question}${marksText}`, maxWidth);
      const qHeight = questionLines.length * 5;

      // Estimate options height
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const optHeights = q.options.map(opt => {
        const lines = doc.splitTextToSize(`( )  ${opt}`, maxWidth - 10);
        return lines.length * 4.5 + 1.5;
      });
      const totalOptHeight = optHeights.reduce((a, b) => a + b, 0);

      const totalItemHeight = qHeight + totalOptHeight + 6;
      y = this.checkPageBreak(doc, y, totalItemHeight);

      // Print Question stem
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(questionLines, 16, y);
      y += qHeight + 1.5;

      // Print Options
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);

      q.options.forEach((opt, oIdx) => {
        const letter = optionLetters[oIdx] || String(oIdx + 1);
        const optPrefix = `   [  ]   ${letter}.  `;
        const optLines = doc.splitTextToSize(`${optPrefix}${opt}`, maxWidth - 6);

        doc.text(optLines, 18, y);
        y += optLines.length * 4.5 + 1.5;
      });

      y += 4; // spacing between questions
    });

    this.addPageFooters(doc, `${content.courseCode} Question Paper — Strictly Confidential`);

    const safeFilename = `${content.courseCode}_Questions_${content.id.substring(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    doc.save(safeFilename);
  }

  /**
   * 2. DOWNLOAD ANSWER KEY PDF (MCQ)
   * Must contain ONLY the answer key:
   * - Course title, code, topic
   * - 1. B, 2. C, 3. A...
   * - Optionally rationale/explanations
   * MUST NOT contain the full question paper!
   */
  downloadMCQAnswerKeyPDF(
    content: GeneratedContent,
    institutionName = 'Department of Computer Science & Engineering'
  ): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 32;

    const meta = [
      { label: 'Course', value: `${content.courseCode} · ${content.courseTitle}` },
      { label: 'Unit', value: content.unitTitle || '' },
      { label: 'Topic', value: content.topicTitle || '' },
      { label: 'Total Questions', value: String(content.content.questions?.length || 0) },
      { label: 'Generated Date', value: new Date(content.createdAt).toLocaleDateString() },
    ];

    let y = this.addAcademicHeader(
      doc,
      'OFFICIAL ANSWER KEY & EVALUATION GUIDE',
      content.title,
      meta,
      institutionName
    );

    // Confidentiality Notice
    doc.setFillColor(254, 242, 242); // red-50
    doc.setDrawColor(254, 202, 202);
    doc.roundedRect(16, y, maxWidth, 9, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28); // red-700
    doc.text(
      'FACULTY CONFIDENTIAL — FOR EVALUATOR & INSTRUCTOR REFERENCE ONLY',
      pageWidth / 2,
      y + 5.5,
      { align: 'center' }
    );

    y += 14;

    // Quick Summary Key Table / Grid
    const questions = content.content.questions || [];
    const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F'];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text('SUMMARY ANSWER KEY', 16, y);
    y += 5;

    // Compact summary table (columns of 5 or 10)
    const colWidth = 28;
    const colsPerRow = Math.min(6, Math.floor(maxWidth / colWidth));
    const rows = Math.ceil(questions.length / colsPerRow);

    for (let r = 0; r < rows; r++) {
      y = this.checkPageBreak(doc, y, 9);
      for (let c = 0; c < colsPerRow; c++) {
        const itemIdx = r * colsPerRow + c;
        if (itemIdx < questions.length) {
          const q = questions[itemIdx];
          const letter = optionLetters[q.correctAnswer] || '?';
          const cellX = 16 + c * colWidth;

          doc.setFillColor(241, 245, 249); // slate-100
          doc.setDrawColor(203, 213, 225);
          doc.roundedRect(cellX, y, colWidth - 2, 7.5, 1, 1, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(71, 85, 105);
          doc.text(`Q${itemIdx + 1}:`, cellX + 3, y + 5);

          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          doc.text(letter, cellX + 16, y + 5);
        }
      }
      y += 9.5;
    }

    y += 5;

    // Detailed Answers & Explanations Breakdown
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text('DETAILED PEDAGOGICAL RATIONALE & ANSWERS', 16, y);
    y += 6;

    questions.forEach((q, idx) => {
      const letter = optionLetters[q.correctAnswer] || '?';
      const selectedOptionText = q.options[q.correctAnswer] || '';

      const answerLine = `Q${idx + 1}.  Correct Option: ${letter} — ${selectedOptionText}`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const answerLines = doc.splitTextToSize(answerLine, maxWidth - 4);
      const ansHeight = answerLines.length * 4.5;

      let expLines: string[] = [];
      let expHeight = 0;
      if (q.explanation) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        expLines = doc.splitTextToSize(`Explanation: ${q.explanation}`, maxWidth - 8);
        expHeight = expLines.length * 4 + 2;
      }

      const totalItemHeight = ansHeight + expHeight + 5;
      y = this.checkPageBreak(doc, y, totalItemHeight);

      // Answer line
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(answerLines, 16, y);
      y += ansHeight + 1;

      // Explanation
      if (expLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(expLines, 20, y);
        y += expHeight;
      }

      y += 2.5;
    });

    this.addPageFooters(doc, `${content.courseCode} Official Answer Key — Evaluator Copy`);

    const safeFilename = `${content.courseCode}_AnswerKey_${content.id.substring(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    doc.save(safeFilename);
  }

  /**
   * 3. DOWNLOAD ASSESSMENT QUESTIONS PDF
   */
  downloadAssessmentQuestionsPDF(
    content: GeneratedContent,
    institutionName = 'Department of Computer Science & Engineering'
  ): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 32;

    const meta = [
      { label: 'Course', value: `${content.courseCode} · ${content.courseTitle}` },
      { label: 'Duration', value: content.content.assessmentMeta?.duration || '90 Mins' },
      { label: 'Total Marks', value: `${content.content.assessmentMeta?.totalMarks || 50} Marks` },
    ];

    let y = this.addAcademicHeader(
      doc,
      'EXAMINATION ASSESSMENT PAPER',
      content.title,
      meta,
      institutionName
    );

    // General Instructions
    if (content.content.assessmentMeta?.instructions) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const instLines = doc.splitTextToSize(content.content.assessmentMeta.instructions, maxWidth - 8);
      const boxHeight = instLines.length * 4 + 7;

      doc.roundedRect(16, y, maxWidth, boxHeight, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text('INSTRUCTIONS TO CANDIDATES:', 20, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(instLines, 20, y + 8.5);

      y += boxHeight + 5;
    }

    const questions = content.content.assessmentQuestions || [];
    questions.forEach((q, idx) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const qPrefix = `Question ${idx + 1} [${q.marks} Marks] (${q.type.replace('_', ' ').toUpperCase()}): `;
      const qLines = doc.splitTextToSize(`${qPrefix}${q.question}`, maxWidth);
      const qHeight = qLines.length * 5;

      y = this.checkPageBreak(doc, y, qHeight + 8);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(qLines, 16, y);
      y += qHeight + 6;
    });

    this.addPageFooters(doc, `${content.courseCode} Assessment Question Paper`);

    const safeFilename = `${content.courseCode}_Assessment_Questions_${content.id.substring(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    doc.save(safeFilename);
  }

  /**
   * 4. DOWNLOAD ASSESSMENT ANSWER KEY / EVALUATION RUBRIC PDF
   */
  downloadAssessmentAnswerKeyPDF(
    content: GeneratedContent,
    institutionName = 'Department of Computer Science & Engineering'
  ): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 32;

    const meta = [
      { label: 'Course', value: `${content.courseCode} · ${content.courseTitle}` },
      { label: 'Max Marks', value: `${content.content.assessmentMeta?.totalMarks || 50} Marks` },
      { label: 'Generated Date', value: new Date(content.createdAt).toLocaleDateString() },
    ];

    let y = this.addAcademicHeader(
      doc,
      'ASSESSMENT ANSWER KEY & MARKING SCHEME',
      content.title,
      meta,
      institutionName
    );

    const questions = content.content.assessmentQuestions || [];
    questions.forEach((q, idx) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const titleLine = `Q${idx + 1}. [${q.marks} Marks] ${q.type.replace('_', ' ').toUpperCase()}`;

      let rubricLines: string[] = [];
      if (q.rubric) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        rubricLines = doc.splitTextToSize(`Grading Rubric / Model Solution:\n${q.rubric}`, maxWidth - 8);
      }

      const totalHeight = 6 + rubricLines.length * 4 + 6;
      y = this.checkPageBreak(doc, y, totalHeight);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(titleLine, 16, y);
      y += 5.5;

      if (rubricLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        doc.text(rubricLines, 20, y);
        y += rubricLines.length * 4 + 3;
      }
      y += 3;
    });

    this.addPageFooters(doc, `${content.courseCode} Marking Scheme — Evaluator Confidential`);

    const safeFilename = `${content.courseCode}_Assessment_AnswerKey_${content.id.substring(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    doc.save(safeFilename);
  }

  /**
   * 5. DOWNLOAD ACTIVITY PDF
   */
  downloadActivityPDF(
    content: GeneratedContent,
    institutionName = 'Department of Computer Science & Engineering'
  ): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 32;
    const act = content.content.activity;
    if (!act) return;

    const meta = [
      { label: 'Course', value: `${content.courseCode} · ${content.courseTitle}` },
      { label: 'Activity Type', value: act.activityType },
      { label: 'Duration', value: act.duration },
      { label: 'Participation', value: act.participation },
    ];

    let y = this.addAcademicHeader(
      doc,
      'CLASSROOM ACTIVE LEARNING PLAN',
      content.title,
      meta,
      institutionName
    );

    // Objective & Resources
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('LEARNING OBJECTIVE:', 16, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const objLines = doc.splitTextToSize(act.learningObjective, maxWidth);
    doc.text(objLines, 16, y);
    y += objLines.length * 4 + 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('REQUIRED RESOURCES & PREREQUISITES:', 16, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const resLines = doc.splitTextToSize(act.resources, maxWidth);
    doc.text(resLines, 16, y);
    y += resLines.length * 4 + 6;

    // Student Instructions
    y = this.checkPageBreak(doc, y, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('STUDENT ACTIVITY INSTRUCTIONS', 16, y);
    y += 5;

    act.studentInstructions.forEach((inst, i) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const lines = doc.splitTextToSize(`${i + 1}.  ${inst}`, maxWidth);
      y = this.checkPageBreak(doc, y, lines.length * 4.5 + 2);
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 2;
    });

    y += 4;

    // Faculty Facilitation Instructions
    y = this.checkPageBreak(doc, y, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('FACULTY FACILITATION GUIDE', 16, y);
    y += 5;

    act.facultyInstructions.forEach((inst, i) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const lines = doc.splitTextToSize(`${i + 1}.  ${inst}`, maxWidth);
      y = this.checkPageBreak(doc, y, lines.length * 4.5 + 2);
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 2;
    });

    this.addPageFooters(doc, `${content.courseCode} Activity Guide`);

    const safeFilename = `${content.courseCode}_Activity_${content.id.substring(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    doc.save(safeFilename);
  }

  /**
   * 6. DOWNLOAD LEARNING MATERIAL PDF
   */
  downloadLearningMaterialPDF(
    content: GeneratedContent,
    institutionName = 'Department of Computer Science & Engineering'
  ): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 32;
    const mat = content.content.material;
    if (!mat) return;

    const meta = [
      { label: 'Course', value: `${content.courseCode} · ${content.courseTitle}` },
      { label: 'Format', value: mat.materialType },
      { label: 'Target', value: mat.targetLevel },
      { label: 'Depth', value: mat.depth },
    ];

    let y = this.addAcademicHeader(
      doc,
      'ACADEMIC LEARNING MATERIAL & NOTES',
      content.title,
      meta,
      institutionName
    );

    mat.sections.forEach(sec => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      const titleLines = doc.splitTextToSize(sec.title, maxWidth);
      y = this.checkPageBreak(doc, y, titleLines.length * 5 + 10);
      doc.text(titleLines, 16, y);
      y += titleLines.length * 5 + 2;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      const contentLines = doc.splitTextToSize(sec.content, maxWidth);

      // Paragraphs handling
      contentLines.forEach((line: string) => {
        y = this.checkPageBreak(doc, y, 5);
        doc.text(line, 16, y);
        y += 4.5;
      });

      y += 4;
    });

    this.addPageFooters(doc, `${content.courseCode} Learning Material`);

    const safeFilename = `${content.courseCode}_LearningMaterial_${content.id.substring(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    doc.save(safeFilename);
  }
}

export const pdfGeneratorService = new PdfGeneratorService();
