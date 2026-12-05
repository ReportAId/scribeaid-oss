export function PageHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h1 className="text-2xl md:text-3xl font-bold">{title}</h1>
        <p className="text-base md:text-lg text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  );
}
