import { SearchClient } from "@/components/search-client";

export default function SearchPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Search &amp; Explore</h1>
        <p className="text-sm text-slate-500">
          Semantic + keyword search across everything you&apos;ve captured.
        </p>
      </div>
      <SearchClient />
    </div>
  );
}
