"use client";

import { ShieldCheck, Briefcase, Users, Landmark } from "lucide-react";
import type { Role } from "@/lib/types";

interface RoleMeta {
  id: Role;
  label: string;
  subtitle: string;
  badgeClass: string;
  activeClass: string;
  Icon: typeof ShieldCheck;
}

export const ROLES: RoleMeta[] = [
  {
    id: "sales",
    label: "Sales",
    subtitle: "Products, Customers, Orders",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    activeClass: "bg-blue-600 text-white border-blue-600 shadow-sm",
    Icon: Briefcase,
  },
  {
    id: "hr",
    label: "HR",
    subtitle: "Departments, Employees, Attendance",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-sm",
    Icon: Users,
  },
  {
    id: "finance",
    label: "Finance",
    subtitle: "Invoices, Expenses, Targets",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    activeClass: "bg-amber-600 text-white border-amber-600 shadow-sm",
    Icon: Landmark,
  },
  {
    id: "admin",
    label: "Admin",
    subtitle: "All 10 Tables",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    activeClass: "bg-indigo-600 text-white border-indigo-600 shadow-sm",
    Icon: ShieldCheck,
  },
];

export function RoleSwitcher({
  role,
  onChange,
}: {
  role: Role;
  onChange: (nextRole: Role) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Role Switcher">
      {ROLES.map((item) => {
        const isActive = item.id === role;
        const Icon = item.Icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            title={item.subtitle}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              isActive
                ? item.activeClass
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
