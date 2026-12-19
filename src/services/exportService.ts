import { GeneratedContent } from '../types/content';

export class ExportService {
  /**
   * Triggers a browser file download using Blob & URL.createObjectURL.
   */
  private triggerDownload(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Sanitizes string for CSV format (escaping double quotes).
   */
  private escapeCSV(field: string | number | undefined): string {
    if (field === undefined || field === null) return '""';
    const stringified = String(field).replace(/"/g, '""');
    return `"${stringified}"`;
  }

  /**
   * Exports single or multiple content items as formatted JSON.
   */
  exportContentAsJSON(content: GeneratedContent | GeneratedContent[]): void {
    const isArray = Array.isArray(content);
    const filename = isArray
      ? `edugen_bulk_export_${Date.now()}.json`
      : `${content.courseCode}_${content.contentType}_${content.id.substring(0, 8)}.json`;

    const jsonString = JSON.stringify(content, null, 2);
    this.triggerDownload(jsonString, filename, 'application/json');
  }

  /**
   * Exports single or multiple content items as structured CSV.
   */
  exportContentAsCSV(content: GeneratedContent | GeneratedContent[]): void {
    const items = Array.isArray(content) ? content : [content];
    const filename = Array.isArray(content)
      ? `edugen_bulk_export_${Date.now()}.csv`
      : `${items[0].courseCode}_${items[0].contentType}_${items[0].id.substring(0, 8)}.csv`;

    const rows: string[] = [];

    // Check if primarily MCQ or mixed
    const allMCQs = items.every(i => i.contentType === 'mcq');

    if (allMCQs) {
      // Standard MCQ CSV structure (Section 16)
      rows.push(
        [
          'Course Code',
          'Course Title',
          'Unit',
          'Topic',
          'Question Number',
          'Question',
          'Option A',
          'Option B',
          'Option C',
          'Option D',
          'Correct Answer',
          'Explanation',
          'Difficulty',
          'Bloom Level',
        ].join(',')
      );

      items.forEach(item => {
        const questions = item.content.questions || [];
        questions.forEach((q, idx) => {
          const optLetters = ['A', 'B', 'C', 'D', 'E'];
          const correctLetter = optLetters[q.correctAnswer] || String(q.correctAnswer + 1);

          rows.push(
            [
              this.escapeCSV(item.courseCode),
              this.escapeCSV(item.courseTitle),
              this.escapeCSV(item.unitTitle || ''),
              this.escapeCSV(item.topicTitle || ''),
              this.escapeCSV(idx + 1),
              this.escapeCSV(q.question),
              this.escapeCSV(q.options[0] || ''),
              this.escapeCSV(q.options[1] || ''),
              this.escapeCSV(q.options[2] || ''),
              this.escapeCSV(q.options[3] || ''),
              this.escapeCSV(`Option ${correctLetter}`),
              this.escapeCSV(q.explanation || ''),
              this.escapeCSV(q.difficulty),
              this.escapeCSV(q.bloomLevel),
            ].join(',')
          );
        });
      });
    } else {
      // Generalized Academic Content CSV
      rows.push(
        [
          'Content ID',
          'Title',
          'Content Type',
          'Course Code',
          'Course Title',
          'Unit',
          'Status',
          'Item / Section',
          'Details / Prompt',
          'Rubric / Key',
          'Marks / Weight',
          'Difficulty',
          'Bloom Level',
          'Created Date',
        ].join(',')
      );

      items.forEach(item => {
        if (item.contentType === 'mcq' && item.content.questions) {
          item.content.questions.forEach((q, idx) => {
            rows.push(
              [
                this.escapeCSV(item.id),
                this.escapeCSV(item.title),
                this.escapeCSV('MCQ'),
                this.escapeCSV(item.courseCode),
                this.escapeCSV(item.courseTitle),
                this.escapeCSV(item.unitTitle || ''),
                this.escapeCSV(item.status),
                this.escapeCSV(`Q${idx + 1}`),
                this.escapeCSV(q.question),
                this.escapeCSV(`Correct: Option ${String.fromCharCode(65 + q.correctAnswer)} | ${q.explanation}`),
                this.escapeCSV('1 Mark'),
                this.escapeCSV(q.difficulty),
                this.escapeCSV(q.bloomLevel),
                this.escapeCSV(item.createdAt),
              ].join(',')
            );
          });
        } else if (item.contentType === 'assessment' && item.content.assessmentQuestions) {
          item.content.assessmentQuestions.forEach((q, idx) => {
            rows.push(
              [
                this.escapeCSV(item.id),
                this.escapeCSV(item.title),
                this.escapeCSV('Assessment'),
                this.escapeCSV(item.courseCode),
                this.escapeCSV(item.courseTitle),
                this.escapeCSV(item.unitTitle || ''),
                this.escapeCSV(item.status),
                this.escapeCSV(`Q${idx + 1} (${q.type})`),
                this.escapeCSV(q.question),
                this.escapeCSV(q.rubric || ''),
                this.escapeCSV(`${q.marks} Marks`),
                this.escapeCSV(q.difficulty),
                this.escapeCSV(q.bloomLevel),
                this.escapeCSV(item.createdAt),
              ].join(',')
            );
          });
        } else if (item.contentType === 'learning-material' && item.content.material?.sections) {
          item.content.material.sections.forEach((sec, idx) => {
            rows.push(
              [
                this.escapeCSV(item.id),
                this.escapeCSV(item.title),
                this.escapeCSV('Learning Material'),
                this.escapeCSV(item.courseCode),
                this.escapeCSV(item.courseTitle),
                this.escapeCSV(item.unitTitle || ''),
                this.escapeCSV(item.status),
                this.escapeCSV(`Section ${idx + 1}: ${sec.title}`),
                this.escapeCSV(sec.content),
                this.escapeCSV(''),
                this.escapeCSV(''),
                this.escapeCSV(''),
                this.escapeCSV(''),
                this.escapeCSV(item.createdAt),
              ].join(',')
            );
          });
        } else if (item.contentType === 'activity' && item.content.activity) {
          const act = item.content.activity;
          rows.push(
            [
              this.escapeCSV(item.id),
              this.escapeCSV(item.title),
              this.escapeCSV('Activity'),
              this.escapeCSV(item.courseCode),
              this.escapeCSV(item.courseTitle),
              this.escapeCSV(item.unitTitle || ''),
              this.escapeCSV(item.status),
              this.escapeCSV(act.activityType),
              this.escapeCSV(`Objective: ${act.learningObjective} | Duration: ${act.duration}`),
              this.escapeCSV(act.resources),
              this.escapeCSV(''),
              this.escapeCSV(act.difficulty),
              this.escapeCSV(''),
              this.escapeCSV(item.createdAt),
            ].join(',')
          );
        }
      });
    }

    this.triggerDownload(rows.join('\n'), filename, 'text/csv;charset=utf-8;');
  }

  /**
   * Exports single or multiple content items as human-readable formatted text document.
   */
  exportContentAsText(content: GeneratedContent | GeneratedContent[]): void {
    const items = Array.isArray(content) ? content : [content];
    const filename = Array.isArray(content)
      ? `edugen_bulk_export_${Date.now()}.txt`
      : `${items[0].courseCode}_${items[0].contentType}_${items[0].id.substring(0, 8)}.txt`;

    const lines: string[] = [];

    lines.push('================================================================================');
    lines.push('EDUGEN FACULTY — ACADEMIC CURRICULUM EXPORT DOCUMENT');
    lines.push(`Generated: ${new Date().toLocaleString()}`);
    lines.push(`Total Content Documents: ${items.length}`);
    lines.push('================================================================================\n');

    items.forEach((item, docIdx) => {
      lines.push(`--------------------------------------------------------------------------------`);
      lines.push(`DOCUMENT #${docIdx + 1}: ${item.title.toUpperCase()}`);
      lines.push(`Course: ${item.courseCode} — ${item.courseTitle}`);
      if (item.unitTitle) lines.push(`Unit: ${item.unitTitle}`);
      if (item.topicTitle) lines.push(`Topic: ${item.topicTitle}`);
      lines.push(`Content Type: ${item.contentType.toUpperCase()}  |  Status: ${item.status.toUpperCase()}  |  Version: v${item.version}`);
      lines.push(`Created: ${new Date(item.createdAt).toLocaleDateString()}`);
      lines.push(`--------------------------------------------------------------------------------\n`);

      // MCQ export format (Section 16)
      if (item.contentType === 'mcq' && item.content.questions) {
        lines.push('MULTIPLE CHOICE QUESTIONS (MCQ BANK):\n');
        item.content.questions.forEach((q, qIdx) => {
          lines.push(`Question ${qIdx + 1}: ${q.question}`);
          const letters = ['A', 'B', 'C', 'D', 'E'];
          q.options.forEach((opt, oIdx) => {
            lines.push(`  ${letters[oIdx]}. ${opt}`);
          });
          lines.push(`  Correct Answer: Option ${letters[q.correctAnswer]}`);
          if (q.explanation) lines.push(`  Explanation: ${q.explanation}`);
          lines.push(`  Difficulty: ${q.difficulty}  |  Bloom Level: ${q.bloomLevel}`);
          lines.push('');
        });
      }

      // Assessment export format (Section 17)
      if (item.contentType === 'assessment') {
        const meta = item.content.assessmentMeta;
        lines.push('EXAMINATION / ASSESSMENT SPECIFICATION:');
        if (meta) {
          lines.push(`Duration: ${meta.duration}  |  Total Marks: ${meta.totalMarks}`);
          lines.push(`General Instructions:\n${meta.instructions}\n`);
        }
        const questions = item.content.assessmentQuestions || [];
        lines.push('EXAMINATION QUESTIONS:');
        questions.forEach((q, qIdx) => {
          lines.push(`Question ${qIdx + 1} [${q.marks} Marks] (${q.type.replace('_', ' ').toUpperCase()}):`);
          lines.push(`  ${q.question}`);
          if (q.rubric) lines.push(`  Grading Rubric: ${q.rubric}`);
          lines.push(`  Difficulty: ${q.difficulty}  |  Bloom Level: ${q.bloomLevel}`);
          lines.push('');
        });
      }

      // Activity export format (Section 18)
      if (item.contentType === 'activity' && item.content.activity) {
        const act = item.content.activity;
        lines.push('CLASSROOM ACTIVE LEARNING PLAN:');
        lines.push(`Activity Type: ${act.activityType}`);
        lines.push(`Duration: ${act.duration}  |  Participation: ${act.participation}`);
        lines.push(`Learning Objective:\n  ${act.learningObjective}\n`);
        lines.push(`Required Resources:\n  ${act.resources}\n`);
        lines.push('Faculty Instructions:');
        act.facultyInstructions.forEach((inst, i) => lines.push(`  ${i + 1}. ${inst}`));
        lines.push('\nStudent Instructions:');
        act.studentInstructions.forEach((inst, i) => lines.push(`  ${i + 1}. ${inst}`));
        if (act.evaluationRubric) {
          lines.push('\nEvaluation Rubric:');
          act.evaluationRubric.forEach(r => lines.push(`  • ${r.criterion} (${r.weight}): ${r.description}`));
        }
        lines.push('');
      }

      // Learning Material export format (Section 19)
      if (item.contentType === 'learning-material' && item.content.material) {
        const mat = item.content.material;
        lines.push('ACADEMIC LECTURE NOTES & TEACHING MATERIAL:');
        lines.push(`Material Format: ${mat.materialType}`);
        lines.push(`Target Learner: ${mat.targetLevel}  |  Depth: ${mat.depth}  |  Exposition Style: ${mat.teachingStyle}\n`);
        mat.sections.forEach(sec => {
          lines.push(`### ${sec.title}`);
          lines.push(sec.content);
          lines.push('');
        });
      }

      lines.push('\n');
    });

    this.triggerDownload(lines.join('\n'), filename, 'text/plain;charset=utf-8;');
  }
}

export const exportService = new ExportService();
