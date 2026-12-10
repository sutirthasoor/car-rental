"use client";
import { SidebarHeader } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";

export default function AppSidebarHeader({ showContent }: { showContent: boolean }) {
  return (
    <SidebarHeader className="px-5 pt-5 pb-8">
      <Link href="/" className={cn("flex items-center gap-2", !showContent ? "justify-center" : "justify-start")}>
        {showContent && <span className="text-lg font-bold text-gray-800 dark:text-white/90">RentOps ERP</span>}
      </Link>
    </SidebarHeader>
  );
}
