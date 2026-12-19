import {
  Course,
  Unit,
  Topic,
  CourseOutcome,
  ReferenceResource,
} from '../types/course';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { INITIAL_MOCK_COURSES } from '../data/mockCourses';
import { INITIAL_DEMO_FACULTY } from '../data/mockFaculty';
import { activityService } from './activityService';

class CourseService {
  private delay(ms: number = 180): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Load all courses from storage, initialize if empty
  private getAllCoursesFromStorage(): Course[] {
    const courses = storage.get<Course[] | null>(STORAGE_KEYS.COURSES, null);
    if (!courses || courses.length === 0) {
      storage.set(STORAGE_KEYS.COURSES, INITIAL_MOCK_COURSES);
      return INITIAL_MOCK_COURSES;
    }
    return courses;
  }

  private saveCoursesToStorage(courses: Course[]): void {
    storage.set(STORAGE_KEYS.COURSES, courses);
  }

  // Get courses filtered by facultyId (Section 8: Faculty -> Course Relationship)
  async getCourses(facultyId?: string): Promise<Course[]> {
    await this.delay(100);
    const targetFacultyId = facultyId || INITIAL_DEMO_FACULTY.id;
    const all = this.getAllCoursesFromStorage();
    return all.filter(c => c.facultyId === targetFacultyId);
  }

  // Get single course by ID
  async getCourse(courseId: string, facultyId?: string): Promise<Course> {
    await this.delay(80);
    const targetFacultyId = facultyId || INITIAL_DEMO_FACULTY.id;
    const all = this.getAllCoursesFromStorage();
    const found = all.find(c => c.id === courseId && (!facultyId || c.facultyId === targetFacultyId));

    if (!found) {
      throw new Error(`Course with ID "${courseId}" was not found.`);
    }

    return found;
  }

  // Create course
  async createCourse(
    data: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Course> {
    await this.delay(220);
    const all = this.getAllCoursesFromStorage();

    // Check duplicate course code for this faculty
    const existingWithCode = all.find(
      c =>
        c.facultyId === data.facultyId &&
        c.courseCode.trim().toUpperCase() === data.courseCode.trim().toUpperCase()
    );
    if (existingWithCode) {
      throw new Error(`Course code "${data.courseCode}" already exists in your curriculum.`);
    }

    const newCourse: Course = {
      ...data,
      id: `course_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      units: data.units || [],
      courseOutcomes: data.courseOutcomes || [],
      references: data.references || [],
      customResources: data.customResources || [],
      status: data.status || 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newCourse, ...all];
    this.saveCoursesToStorage(updated);

    activityService.logActivity(
      `Course Created: ${newCourse.courseCode}`,
      `Added "${newCourse.title}" (${newCourse.units.length} units defined).`,
      'Course',
      `/courses/${newCourse.id}`,
      'New Course'
    );

    return newCourse;
  }

  // Update course
  async updateCourse(courseId: string, data: Partial<Course>): Promise<Course> {
    await this.delay(180);
    const all = this.getAllCoursesFromStorage();
    const index = all.findIndex(c => c.id === courseId);
    if (index === -1) {
      throw new Error(`Course with ID "${courseId}" does not exist.`);
    }

    const current = all[index];

    // If changing course code, check duplicate
    if (data.courseCode && data.courseCode.toUpperCase() !== current.courseCode.toUpperCase()) {
      const codeDuplicate = all.find(
        c =>
          c.id !== courseId &&
          c.facultyId === current.facultyId &&
          c.courseCode.toUpperCase() === data.courseCode!.toUpperCase()
      );
      if (codeDuplicate) {
        throw new Error(`Course code "${data.courseCode}" is already in use.`);
      }
    }

    const updatedCourse: Course = {
      ...current,
      ...data,
      updatedAt: new Date().toISOString(),
    };

    all[index] = updatedCourse;
    this.saveCoursesToStorage(all);

    activityService.logActivity(
      `Course Updated: ${updatedCourse.courseCode}`,
      `Modified curriculum parameters for "${updatedCourse.title}".`,
      'Course',
      `/courses/${updatedCourse.id}`,
      'Updated'
    );

    return updatedCourse;
  }

  // Delete course
  async deleteCourse(courseId: string): Promise<void> {
    await this.delay(200);
    const all = this.getAllCoursesFromStorage();
    const target = all.find(c => c.id === courseId);
    if (!target) return;

    const filtered = all.filter(c => c.id !== courseId);
    this.saveCoursesToStorage(filtered);

    activityService.logActivity(
      `Course Deleted: ${target.courseCode}`,
      `Removed "${target.title}" and associated units and outcomes.`,
      'Course',
      '/courses',
      'Deleted'
    );
  }

  // Duplicate course (Section 20)
  async duplicateCourse(courseId: string): Promise<Course> {
    await this.delay(250);
    const original = await this.getCourse(courseId);
    const all = this.getAllCoursesFromStorage();

    // Determine unique course code copy
    let copyCode = `${original.courseCode}-COPY`;
    let counter = 1;
    while (all.some(c => c.facultyId === original.facultyId && c.courseCode === copyCode)) {
      counter++;
      copyCode = `${original.courseCode}-COPY${counter}`;
    }

    const newId = `course_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Deep copy units with fresh IDs
    const duplicatedUnits: Unit[] = original.units.map((unit, uIdx) => {
      const unitId = `unit_${newId}_${uIdx + 1}`;
      return {
        ...unit,
        id: unitId,
        courseId: newId,
        topics: unit.topics.map((top, tIdx) => ({
          ...top,
          id: `top_${unitId}_${tIdx + 1}`,
          unitId: unitId,
        })),
      };
    });

    // Deep copy outcomes with fresh IDs
    const duplicatedOutcomes: CourseOutcome[] = original.courseOutcomes.map((co, cIdx) => ({
      ...co,
      id: `co_${newId}_${cIdx + 1}`,
      courseId: newId,
    }));

    // Deep copy references
    const duplicatedReferences: ReferenceResource[] = original.references.map((ref, rIdx) => ({
      ...ref,
      id: `ref_${newId}_${rIdx + 1}`,
    }));

    const duplicatedCustomResources: ReferenceResource[] = (original.customResources || []).map((ref, rIdx) => ({
      ...ref,
      id: `cust_${newId}_${rIdx + 1}`,
    }));

    const duplicatedCourse: Course = {
      ...original,
      id: newId,
      courseCode: copyCode,
      title: `${original.title} (Copy)`,
      units: duplicatedUnits,
      courseOutcomes: duplicatedOutcomes,
      references: duplicatedReferences,
      customResources: duplicatedCustomResources,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [duplicatedCourse, ...all];
    this.saveCoursesToStorage(updated);

    activityService.logActivity(
      `Course Duplicated: ${duplicatedCourse.courseCode}`,
      `Created clone of "${original.title}".`,
      'Course',
      `/courses/${duplicatedCourse.id}`,
      'Cloned'
    );

    return duplicatedCourse;
  }

  // Archive course (Section 19)
  async archiveCourse(courseId: string): Promise<Course> {
    const updated = await this.updateCourse(courseId, { status: 'archived' });
    activityService.logActivity(
      `Course Archived: ${updated.courseCode}`,
      `Archived "${updated.title}" from active semester schedule.`,
      'Course',
      `/courses/${updated.id}`,
      'Archived'
    );
    return updated;
  }

  // Restore course (Section 19)
  async restoreCourse(courseId: string): Promise<Course> {
    const updated = await this.updateCourse(courseId, { status: 'active' });
    activityService.logActivity(
      `Course Restored: ${updated.courseCode}`,
      `Restored "${updated.title}" to active status.`,
      'Course',
      `/courses/${updated.id}`,
      'Active'
    );
    return updated;
  }

  // Update Syllabus
  async updateSyllabus(courseId: string, syllabus: string): Promise<Course> {
    return this.updateCourse(courseId, { syllabus });
  }

  // --- UNITS MANAGEMENT ---
  async addUnit(
    courseId: string,
    unitData: { unitNumber?: number; title: string; description?: string }
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    const nextUnitNum = unitData.unitNumber || (course.units.length > 0 ? Math.max(...course.units.map(u => u.unitNumber)) + 1 : 1);

    const newUnit: Unit = {
      id: `unit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      courseId,
      unitNumber: nextUnitNum,
      title: unitData.title.trim(),
      description: unitData.description?.trim(),
      topics: [],
    };

    const updatedUnits = [...course.units, newUnit].sort((a, b) => a.unitNumber - b.unitNumber);
    return this.updateCourse(courseId, { units: updatedUnits });
  }

  async updateUnit(
    courseId: string,
    unitId: string,
    updates: Partial<Unit>
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    const updatedUnits = course.units.map(u => {
      if (u.id === unitId) {
        return { ...u, ...updates };
      }
      return u;
    });

    return this.updateCourse(courseId, { units: updatedUnits });
  }

  async deleteUnit(courseId: string, unitId: string): Promise<Course> {
    const course = await this.getCourse(courseId);
    const updatedUnits = course.units.filter(u => u.id !== unitId);
    return this.updateCourse(courseId, { units: updatedUnits });
  }

  async reorderUnits(courseId: string, unitId: string, direction: 'up' | 'down'): Promise<Course> {
    const course = await this.getCourse(courseId);
    const index = course.units.findIndex(u => u.id === unitId);
    if (index === -1) return course;

    const newUnits = [...course.units];
    if (direction === 'up' && index > 0) {
      const temp = newUnits[index];
      newUnits[index] = newUnits[index - 1];
      newUnits[index - 1] = temp;
    } else if (direction === 'down' && index < newUnits.length - 1) {
      const temp = newUnits[index];
      newUnits[index] = newUnits[index + 1];
      newUnits[index + 1] = temp;
    }

    // Renumber sequentially
    const renumbered = newUnits.map((u, idx) => ({ ...u, unitNumber: idx + 1 }));
    return this.updateCourse(courseId, { units: renumbered });
  }

  // --- TOPIC MANAGEMENT ---
  async addTopic(
    courseId: string,
    unitId: string,
    topicData: { title: string; description?: string; estimatedHours?: number; learningObjectives?: string[] }
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    const newTopic: Topic = {
      id: `top_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      unitId,
      title: topicData.title.trim(),
      description: topicData.description?.trim(),
      estimatedHours: topicData.estimatedHours,
      learningObjectives: topicData.learningObjectives,
    };

    const updatedUnits = course.units.map(u => {
      if (u.id === unitId) {
        return { ...u, topics: [...u.topics, newTopic] };
      }
      return u;
    });

    return this.updateCourse(courseId, { units: updatedUnits });
  }

  async updateTopic(
    courseId: string,
    unitId: string,
    topicId: string,
    updates: Partial<Topic>
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    const updatedUnits = course.units.map(u => {
      if (u.id === unitId) {
        return {
          ...u,
          topics: u.topics.map(t => (t.id === topicId ? { ...t, ...updates } : t)),
        };
      }
      return u;
    });

    return this.updateCourse(courseId, { units: updatedUnits });
  }

  async deleteTopic(courseId: string, unitId: string, topicId: string): Promise<Course> {
    const course = await this.getCourse(courseId);
    const updatedUnits = course.units.map(u => {
      if (u.id === unitId) {
        return {
          ...u,
          topics: u.topics.filter(t => t.id !== topicId),
        };
      }
      return u;
    });

    return this.updateCourse(courseId, { units: updatedUnits });
  }

  // --- COURSE OUTCOMES ---
  async addOutcome(
    courseId: string,
    outcomeData: { code?: string; description: string; bloomLevel?: string }
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    const nextCode = outcomeData.code?.trim() || `CO${course.courseOutcomes.length + 1}`;

    const newOutcome: CourseOutcome = {
      id: `co_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      courseId,
      code: nextCode,
      description: outcomeData.description.trim(),
      bloomLevel: outcomeData.bloomLevel || 'Understand',
    };

    const updatedOutcomes = [...course.courseOutcomes, newOutcome];
    return this.updateCourse(courseId, { courseOutcomes: updatedOutcomes });
  }

  async updateOutcome(
    courseId: string,
    outcomeId: string,
    updates: Partial<CourseOutcome>
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    const updatedOutcomes = course.courseOutcomes.map(o => (o.id === outcomeId ? { ...o, ...updates } : o));
    return this.updateCourse(courseId, { courseOutcomes: updatedOutcomes });
  }

  async deleteOutcome(courseId: string, outcomeId: string): Promise<Course> {
    const course = await this.getCourse(courseId);
    const updatedOutcomes = course.courseOutcomes.filter(o => o.id !== outcomeId);
    return this.updateCourse(courseId, { courseOutcomes: updatedOutcomes });
  }

  // --- REFERENCES & CUSTOM RESOURCES ---
  async addReference(courseId: string, refData: Omit<ReferenceResource, 'id'>): Promise<Course> {
    const course = await this.getCourse(courseId);
    const newRef: ReferenceResource = {
      ...refData,
      id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    };

    if (refData.isCustom) {
      const customResources = [...(course.customResources || []), newRef];
      return this.updateCourse(courseId, { customResources });
    } else {
      const references = [...course.references, newRef];
      return this.updateCourse(courseId, { references });
    }
  }

  async updateReference(
    courseId: string,
    referenceId: string,
    updates: Partial<ReferenceResource>,
    isCustom: boolean = false
  ): Promise<Course> {
    const course = await this.getCourse(courseId);
    if (isCustom) {
      const customResources = (course.customResources || []).map(r =>
        r.id === referenceId ? { ...r, ...updates } : r
      );
      return this.updateCourse(courseId, { customResources });
    } else {
      const references = course.references.map(r => (r.id === referenceId ? { ...r, ...updates } : r));
      return this.updateCourse(courseId, { references });
    }
  }

  async deleteReference(courseId: string, referenceId: string, isCustom: boolean = false): Promise<Course> {
    const course = await this.getCourse(courseId);
    if (isCustom) {
      const customResources = (course.customResources || []).filter(r => r.id !== referenceId);
      return this.updateCourse(courseId, { customResources });
    } else {
      const references = course.references.filter(r => r.id !== referenceId);
      return this.updateCourse(courseId, { references });
    }
  }
}

export const courseService = new CourseService();
