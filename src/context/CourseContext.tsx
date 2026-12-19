import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { Course, Unit, Topic, CourseOutcome, ReferenceResource } from '../types/course';
import { courseService } from '../services/courseService';
import { useAuth } from './AuthContext';

interface CourseContextValue {
  courses: Course[];
  isLoading: boolean;
  error: string | null;
  activeCourses: Course[];
  archivedCourses: Course[];
  totalCoursesCount: number;
  totalUnitsCount: number;
  totalTopicsCount: number;
  refreshCourses: () => Promise<void>;
  getCourseById: (id: string) => Course | undefined;
  createCourse: (data: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Course>;
  updateCourse: (id: string, data: Partial<Course>) => Promise<Course>;
  deleteCourse: (id: string) => Promise<void>;
  duplicateCourse: (id: string) => Promise<Course>;
  archiveCourse: (id: string) => Promise<Course>;
  restoreCourse: (id: string) => Promise<Course>;
  updateSyllabus: (courseId: string, syllabus: string) => Promise<Course>;
  addUnit: (
    courseId: string,
    unit: { unitNumber?: number; title: string; description?: string }
  ) => Promise<Course>;
  updateUnit: (courseId: string, unitId: string, updates: Partial<Unit>) => Promise<Course>;
  deleteUnit: (courseId: string, unitId: string) => Promise<Course>;
  reorderUnits: (courseId: string, unitId: string, direction: 'up' | 'down') => Promise<Course>;
  addTopic: (
    courseId: string,
    unitId: string,
    topic: { title: string; description?: string; estimatedHours?: number; learningObjectives?: string[] }
  ) => Promise<Course>;
  updateTopic: (
    courseId: string,
    unitId: string,
    topicId: string,
    updates: Partial<Topic>
  ) => Promise<Course>;
  deleteTopic: (courseId: string, unitId: string, topicId: string) => Promise<Course>;
  addOutcome: (
    courseId: string,
    outcome: { code?: string; description: string; bloomLevel?: string }
  ) => Promise<Course>;
  updateOutcome: (
    courseId: string,
    outcomeId: string,
    updates: Partial<CourseOutcome>
  ) => Promise<Course>;
  deleteOutcome: (courseId: string, outcomeId: string) => Promise<Course>;
  addReference: (courseId: string, ref: Omit<ReferenceResource, 'id'>) => Promise<Course>;
  updateReference: (
    courseId: string,
    refId: string,
    updates: Partial<ReferenceResource>,
    isCustom?: boolean
  ) => Promise<Course>;
  deleteReference: (courseId: string, refId: string, isCustom?: boolean) => Promise<Course>;
}

const CourseContext = createContext<CourseContextValue | undefined>(undefined);

export const CourseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const facultyId = user?.id;

  const refreshCourses = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await courseService.getCourses(facultyId);
      setCourses(data);
    } catch (err: any) {
      console.error('Failed to load courses:', err);
      setError(err.message || 'Unable to load courses.');
    } finally {
      setIsLoading(false);
    }
  }, [facultyId]);

  useEffect(() => {
    refreshCourses();
  }, [refreshCourses]);

  const getCourseById = useCallback(
    (id: string) => courses.find(c => c.id === id),
    [courses]
  );

  const createCourse = useCallback(
    async (data: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>) => {
      const created = await courseService.createCourse({
        ...data,
        facultyId: facultyId || 'fac-ananya-01',
      });
      setCourses(prev => [created, ...prev]);
      return created;
    },
    [facultyId]
  );

  const updateCourse = useCallback(async (id: string, data: Partial<Course>) => {
    const updated = await courseService.updateCourse(id, data);
    setCourses(prev => prev.map(c => (c.id === id ? updated : c)));
    return updated;
  }, []);

  const deleteCourse = useCallback(async (id: string) => {
    await courseService.deleteCourse(id);
    setCourses(prev => prev.filter(c => c.id !== id));
  }, []);

  const duplicateCourse = useCallback(async (id: string) => {
    const duplicated = await courseService.duplicateCourse(id);
    setCourses(prev => [duplicated, ...prev]);
    return duplicated;
  }, []);

  const archiveCourse = useCallback(async (id: string) => {
    const archived = await courseService.archiveCourse(id);
    setCourses(prev => prev.map(c => (c.id === id ? archived : c)));
    return archived;
  }, []);

  const restoreCourse = useCallback(async (id: string) => {
    const restored = await courseService.restoreCourse(id);
    setCourses(prev => prev.map(c => (c.id === id ? restored : c)));
    return restored;
  }, []);

  const updateSyllabus = useCallback(async (courseId: string, syllabus: string) => {
    const updated = await courseService.updateSyllabus(courseId, syllabus);
    setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
    return updated;
  }, []);

  const addUnit = useCallback(
    async (courseId: string, unit: { unitNumber?: number; title: string; description?: string }) => {
      const updated = await courseService.addUnit(courseId, unit);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const updateUnit = useCallback(
    async (courseId: string, unitId: string, updates: Partial<Unit>) => {
      const updated = await courseService.updateUnit(courseId, unitId, updates);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const deleteUnit = useCallback(async (courseId: string, unitId: string) => {
    const updated = await courseService.deleteUnit(courseId, unitId);
    setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
    return updated;
  }, []);

  const reorderUnits = useCallback(
    async (courseId: string, unitId: string, direction: 'up' | 'down') => {
      const updated = await courseService.reorderUnits(courseId, unitId, direction);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const addTopic = useCallback(
    async (
      courseId: string,
      unitId: string,
      topic: { title: string; description?: string; estimatedHours?: number; learningObjectives?: string[] }
    ) => {
      const updated = await courseService.addTopic(courseId, unitId, topic);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const updateTopic = useCallback(
    async (courseId: string, unitId: string, topicId: string, updates: Partial<Topic>) => {
      const updated = await courseService.updateTopic(courseId, unitId, topicId, updates);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const deleteTopic = useCallback(async (courseId: string, unitId: string, topicId: string) => {
    const updated = await courseService.deleteTopic(courseId, unitId, topicId);
    setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
    return updated;
  }, []);

  const addOutcome = useCallback(
    async (courseId: string, outcome: { code?: string; description: string; bloomLevel?: string }) => {
      const updated = await courseService.addOutcome(courseId, outcome);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const updateOutcome = useCallback(
    async (courseId: string, outcomeId: string, updates: Partial<CourseOutcome>) => {
      const updated = await courseService.updateOutcome(courseId, outcomeId, updates);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const deleteOutcome = useCallback(async (courseId: string, outcomeId: string) => {
    const updated = await courseService.deleteOutcome(courseId, outcomeId);
    setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
    return updated;
  }, []);

  const addReference = useCallback(
    async (courseId: string, ref: Omit<ReferenceResource, 'id'>) => {
      const updated = await courseService.addReference(courseId, ref);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const updateReference = useCallback(
    async (
      courseId: string,
      refId: string,
      updates: Partial<ReferenceResource>,
      isCustom?: boolean
    ) => {
      const updated = await courseService.updateReference(courseId, refId, updates, isCustom);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const deleteReference = useCallback(
    async (courseId: string, refId: string, isCustom?: boolean) => {
      const updated = await courseService.deleteReference(courseId, refId, isCustom);
      setCourses(prev => prev.map(c => (c.id === courseId ? updated : c)));
      return updated;
    },
    []
  );

  const activeCourses = useMemo(() => courses.filter(c => c.status === 'active'), [courses]);
  const archivedCourses = useMemo(() => courses.filter(c => c.status === 'archived'), [courses]);

  const totalCoursesCount = activeCourses.length;
  const totalUnitsCount = useMemo(
    () => activeCourses.reduce((sum, c) => sum + (c.units?.length || 0), 0),
    [activeCourses]
  );
  const totalTopicsCount = useMemo(
    () =>
      activeCourses.reduce(
        (sum, c) =>
          sum + (c.units ? c.units.reduce((uSum, u) => uSum + (u.topics?.length || 0), 0) : 0),
        0
      ),
    [activeCourses]
  );

  const value = useMemo(
    () => ({
      courses,
      isLoading,
      error,
      activeCourses,
      archivedCourses,
      totalCoursesCount,
      totalUnitsCount,
      totalTopicsCount,
      refreshCourses,
      getCourseById,
      createCourse,
      updateCourse,
      deleteCourse,
      duplicateCourse,
      archiveCourse,
      restoreCourse,
      updateSyllabus,
      addUnit,
      updateUnit,
      deleteUnit,
      reorderUnits,
      addTopic,
      updateTopic,
      deleteTopic,
      addOutcome,
      updateOutcome,
      deleteOutcome,
      addReference,
      updateReference,
      deleteReference,
    }),
    [
      courses,
      isLoading,
      error,
      activeCourses,
      archivedCourses,
      totalCoursesCount,
      totalUnitsCount,
      totalTopicsCount,
      refreshCourses,
      getCourseById,
      createCourse,
      updateCourse,
      deleteCourse,
      duplicateCourse,
      archiveCourse,
      restoreCourse,
      updateSyllabus,
      addUnit,
      updateUnit,
      deleteUnit,
      reorderUnits,
      addTopic,
      updateTopic,
      deleteTopic,
      addOutcome,
      updateOutcome,
      deleteOutcome,
      addReference,
      updateReference,
      deleteReference,
    ]
  );

  return <CourseContext.Provider value={value}>{children}</CourseContext.Provider>;
};

export function useCourses(): CourseContextValue {
  const context = useContext(CourseContext);
  if (!context) {
    throw new Error('useCourses must be used within a CourseProvider');
  }
  return context;
}
