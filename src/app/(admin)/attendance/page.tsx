"use client";

import React from "react";
import { AttendanceTerminal } from "@/components/AttendanceTerminal";
import { CardListSkeleton, SkeletonBlock } from "@/components/ui/Skeleton";
import { useAuthSession } from "@/lib/useAuthSession";

export default function AttendancePage() {
  const { data: session, loading } = useAuthSession({ requireStaff: true });

  if (loading || !session) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-5">
        <SkeletonBlock className="h-64 w-full rounded-lg" />
        <CardListSkeleton rows={5} />
      </div>
    );
  }

  const fullScreen = Boolean(session.branch?.weeklyTimings?.attendanceFullScreen);

  return <AttendanceTerminal session={session} fullScreen={fullScreen} />;
}
