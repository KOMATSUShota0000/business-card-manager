import { Shell } from "@/components/shell";
import { requirePageUser } from "@/lib/auth";
import { NewCard } from "./new-card";

export default async function NewCardPage() {
  return (
    <Shell user={await requirePageUser()}>
      <h1>名刺を登録</h1>
      <NewCard />
    </Shell>
  );
}
