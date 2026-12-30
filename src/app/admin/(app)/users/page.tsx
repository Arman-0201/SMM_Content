import { UserList } from "@/components/admin/user-list";
import type { Search } from "@/lib/admin";

export default function Users({ searchParams }: Search) { return <UserList searchParams={searchParams} students={false} />; }
