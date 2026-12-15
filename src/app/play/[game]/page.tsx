import Play from "@/components/Play";
export default async function Page({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  return <Play id={game} />;
}
