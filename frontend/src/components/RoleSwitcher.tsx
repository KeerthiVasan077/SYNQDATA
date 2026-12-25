"use client";

import { ShieldCheck, Briefcase, Users, Landmark, Table2 } from "lucide-react";
import type { Role } from "@/types/contracts";

interface RoleMeta {
  id: Role;
  label: string;
  subtitle: string;
  activeClass: string;
  badgeClass: string;
  Icon: typeof ShieldCheck;
}

export const ROLES: RoleMeta[] = [
  {
    id: "sales",
    label: "Sales",
    subtitle: "Products, Customers, Orders",
    activeClass: "bg-blue-600 text-white border-blue-600 shadow-xs",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200/80",
    Icon: Briefcase,
  },
  {
    id: "hr",
    label: "HR",
    subtitle: "Departments, Employees, Attendance",
    activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    Icon: Users,
  },
  {
    id: "finance",
    label: "Finance",
    subtitle: "Invoices, Expenses, Targets",
    activeClass: "bg-amber-600 text-white border-amber-600 shadow-xs",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200/80",
    Icon: Landmark,
  },
  {
    id: "admin",
    label: "Admin",
    subtitle: "All 10 Tables",
    activeClass: "bg-indigo-600 text-white border-indigo-600 shadow-xs",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    Icon: ShieldCheck,
  },
];

export const ROLE_ALLOWED_TABLES: Record<Role, string[]> = {
  sales: ["products", "customers", "orders", "order_items"],
  hr: ["departments", "employees", "attendance"],
  finance: ["invoices", "expenses", "monthly_targets", "orders", "departments"],
  admin: [
    "products",
    "customers",
    "orders",
    "order_items",
    "departments",
    "employees",
    "attendance",
    "invoices",
    "expenses",
    "monthly_targets",
  ],
};

export function RoleSwitcher({
  role,
  onChange,
  allowedTables,
  showTableBadges = true,
}: {
  role: Role;
  onChange: (nextRole: Role) => void;
  allowedTables?: string[];
  showTableBadges?: boolean;
}) {
  const activeMeta = ROLES.find((r) => r.id === role) ?? ROLES[0];
  const tables =
    allowedTables && allowedTables.length > 0
      ? allowedTables
      : ROLE_ALLOWED_TABLES[role];

  return (
    <div className="flex flex-col items-end gap-2">
      <div
        className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
        role="group"
        aria-label="Role Switcher"
      >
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
                  : "border-transparent bg-transparent text-slate-600 hover:bg-white hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {showTableBadges && (
        <div className="flex flex-wrap items-center justify-end gap-1 max-w-xl">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-0.5">
            <Table2 className="h-3 w-3" />
            Scope:
          </span>
          {tables.map((tbl) => (
            <span
              key={tbl}
              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${activeMeta.badgeClass}`}
            >
              {tbl}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
