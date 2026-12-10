'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Material } from '@/lib/api';

export interface ActiveCourseInfo {
  courseId: string;
  courseTitle: string;
  materials: Material[];
}

interface ActiveCourseContextValue {
  activeCourse: ActiveCourseInfo | null;
  setActiveCourse: (info: ActiveCourseInfo | null) => void;
}

const ActiveCourseContext = createContext<ActiveCourseContextValue>({
  activeCourse: null,
  setActiveCourse: () => {},
});

export function ActiveCourseProvider({ children }: { children: React.ReactNode }) {
  const [activeCourse, setActiveCourseState] = useState<ActiveCourseInfo | null>(null);

  const setActiveCourse = useCallback((info: ActiveCourseInfo | null) => {
    setActiveCourseState(info);
  }, []);

  const value = useMemo(
    () => ({ activeCourse, setActiveCourse }),
    [activeCourse, setActiveCourse]
  );

  return (
    <ActiveCourseContext.Provider value={value}>{children}</ActiveCourseContext.Provider>
  );
}

export function useActiveCourse() {
  return useContext(ActiveCourseContext);
}
