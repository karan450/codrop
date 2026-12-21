import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
	Copy,
	Download,
	Trash2,
	ArrowUpRight,
	Search,
	Check,
	Paperclip,
	Eye,
	EyeOff,
	Lock,
	Unlock,
} from "lucide-react";
import { formatBytes, timeAgo } from "../utils/format";
import Brand from "../components/Brand";

function BoxCheckbox({ checked, onChange }) {
	return (
		<button
			type="button"
			onClick={(e) => {
				e.preventDefault();
				e.stopPropagation();
				onChange();
			}}
			className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
				checked
					? "border-saffron-500 bg-saffron-500 text-black"
					: "border-white/20 bg-transparent text-transparent hover:border-saffron-500/60"
			}`}
			aria-checked={checked}
			role="checkbox"
		>
			<Check className="h-3 w-3 stroke-[3]" />
		</button>
	);
}

function getFileExt(name = "") {
	const parts = name.split(".");
	if (parts.length < 2) return "FILE";
	return parts.pop().slice(0, 6).toUpperCase();
}

export default function Manage({ notify }) {
	const navigate = useNavigate();
	const [tab, setTab] = useState("rooms"); // 'rooms' | 'files'
	const [query, setQuery] = useState("");
	const [roomFilter, setRoomFilter] = useState("all"); // 'all' | 'home' | 'hidden' | 'empty'
	const [fileFilter, setFileFilter] = useState("all"); // 'all' | 'home' | 'hidden' | 'images'
	const [sortBy, setSortBy] = useState("newest"); // 'newest' | 'oldest' | 'size' | 'name'

	const [rooms, setRooms] = useState([]);
	const [files, setFiles] = useState([]);
	const [stats, setStats] = useState({
		roomsCount: 0,
		filesCount: 0,
		uploadsBytes: 0,
		dataBytes: 0,
		totalBytes: 0,
		diskTotalBytes: null,
		diskFreeBytes: null,
	});
	const [loading, setLoading] = useState(true);

	const [selectedRooms, setSelectedRooms] = useState(() => new Set());
	const [selectedFiles, setSelectedFiles] = useState(() => new Set());
	const [confirmSingleId, setConfirmSingleId] = useState(null);
	const [confirmBulk, setConfirmBulk] = useState(false);

	const fetchOverview = async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/manage/overview");
			if (res.status === 401) {
				navigate("/login", { state: { from: "/manage" }, replace: true });
				return;
			}
			const data = await res.json();
			setRooms(data.rooms || []);
			setFiles(data.files || []);
			setStats(data.stats || { roomsCount: 0, filesCount: 0, totalBytes: 0 });
		} catch {
			notify("Failed to load vault", "error");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchOverview();
	}, []);

	const handleToggleRoomHome = async (room) => {
		try {
			const res = await fetch(`/api/manage/rooms/${room.slug}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ showOnHome: !room.showOnHome }),
			});
			if (!res.ok) throw new Error("Update failed");
			setRooms((prev) =>
				prev.map((r) =>
					r.slug === room.slug ? { ...r, showOnHome: !room.showOnHome } : r,
				),
			);
			notify(
				!room.showOnHome
					? `/${room.slug} shown on home`
					: `/${room.slug} hidden from home`,
			);
		} catch (err) {
			notify(err.message, "error");
		}
	};

	const handleToggleRoomEdit = async (room) => {
		try {
			const res = await fetch(`/api/manage/rooms/${room.slug}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ allowPublicEdit: !room.allowPublicEdit }),
			});
			if (!res.ok) throw new Error("Update failed");
			setRooms((prev) =>
				prev.map((r) =>
					r.slug === room.slug
						? { ...r, allowPublicEdit: !room.allowPublicEdit }
						: r,
				),
			);
			notify(
				!room.allowPublicEdit
					? `/${room.slug} is now Read & Write`
					: `/${room.slug} is now Read-Only`,
			);
		} catch (err) {
			notify(err.message, "error");
		}
	};

	const handleToggleFileHome = async (file) => {
		try {
			const res = await fetch(`/api/manage/files/${file.id}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ showOnHome: !file.showOnHome }),
			});
			if (!res.ok) throw new Error("Update failed");
			setFiles((prev) =>
				prev.map((f) =>
					f.id === file.id ? { ...f, showOnHome: !file.showOnHome } : f,
				),
			);
			notify(!file.showOnHome ? "Shown on home" : "Hidden from home");
		} catch (err) {
			notify(err.message, "error");
		}
	};

	const handleDeleteRoom = async (slug) => {
		if (confirmSingleId !== `room:${slug}`) {
			setConfirmSingleId(`room:${slug}`);
			setTimeout(
				() => setConfirmSingleId((c) => (c === `room:${slug}` ? null : c)),
				3500,
			);
			return;
		}

		try {
			const res = await fetch(`/api/manage/rooms/${slug}`, {
				method: "DELETE",
			});
			if (!res.ok) throw new Error("Delete failed");
			setSelectedRooms((prev) => {
				const next = new Set(prev);
				next.delete(slug);
				return next;
			});
			setConfirmSingleId(null);
			notify(`Deleted /${slug}`);
			fetchOverview();
		} catch (err) {
			notify(err.message, "error");
		}
	};

	const handleDeleteFile = async (id) => {
		if (confirmSingleId !== `file:${id}`) {
			setConfirmSingleId(`file:${id}`);
			setTimeout(
				() => setConfirmSingleId((c) => (c === `file:${id}` ? null : c)),
				3500,
			);
			return;
		}

		try {
			const res = await fetch(`/api/manage/files/${id}`, { method: "DELETE" });
			if (!res.ok) throw new Error("Delete failed");
			setSelectedFiles((prev) => {
				const next = new Set(prev);
				next.delete(id);
				return next;
			});
			setConfirmSingleId(null);
			notify("File deleted");
			fetchOverview();
		} catch (err) {
			notify(err.message, "error");
		}
	};

	const handleBulkDelete = async () => {
		if (!confirmBulk) {
			setConfirmBulk(true);
			setTimeout(() => setConfirmBulk(false), 3500);
			return;
		}

		const roomSlugs = tab === "rooms" ? Array.from(selectedRooms) : [];
		const fileIds = tab === "files" ? Array.from(selectedFiles) : [];

		try {
			const res = await fetch("/api/manage/bulk-delete", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ roomSlugs, fileIds }),
			});
			if (!res.ok) throw new Error("Bulk delete failed");
			setConfirmBulk(false);
			if (tab === "rooms") setSelectedRooms(new Set());
			else setSelectedFiles(new Set());
			notify(`Deleted ${roomSlugs.length + fileIds.length} items`);
			fetchOverview();
		} catch (err) {
			notify(err.message, "error");
		}
	};

	const copyUrl = async (path) => {
		await navigator.clipboard.writeText(`${window.location.origin}${path}`);
		notify("Copied");
	};

	const emptyRoomsCount = useMemo(
		() => rooms.filter((r) => r.codeLength === 0 && r.filesCount === 0).length,
		[rooms],
	);

	const filteredRooms = useMemo(() => {
		const q = query.trim().toLowerCase();
		let list = rooms.filter((r) => {
			if (roomFilter === "home" && !r.showOnHome) return false;
			if (roomFilter === "hidden" && r.showOnHome) return false;
			if (roomFilter === "empty" && (r.codeLength > 0 || r.filesCount > 0))
				return false;
			if (!q) return true;
			return (
				r.slug.toLowerCase().includes(q) ||
				r.language.toLowerCase().includes(q) ||
				(r.preview || "").toLowerCase().includes(q)
			);
		});

		list = [...list].sort((a, b) => {
			if (sortBy === "oldest") return (a.updatedAt || 0) - (b.updatedAt || 0);
			if (sortBy === "size") return (b.codeLength || 0) - (a.codeLength || 0);
			if (sortBy === "name") return a.slug.localeCompare(b.slug);
			return (b.updatedAt || 0) - (a.updatedAt || 0);
		});
		return list;
	}, [rooms, query, roomFilter, sortBy]);

	const filteredFiles = useMemo(() => {
		const q = query.trim().toLowerCase();
		let list = files.filter((f) => {
			if (fileFilter === "home" && !f.showOnHome) return false;
			if (fileFilter === "hidden" && f.showOnHome) return false;
			if (fileFilter === "images" && !f.mimeType?.startsWith("image/"))
				return false;
			if (!q) return true;
			return (
				f.originalName.toLowerCase().includes(q) ||
				(f.roomSlug || "").toLowerCase().includes(q)
			);
		});

		list = [...list].sort((a, b) => {
			if (sortBy === "oldest") return (a.createdAt || 0) - (b.createdAt || 0);
			if (sortBy === "size") return (b.size || 0) - (a.size || 0);
			if (sortBy === "name")
				return a.originalName.localeCompare(b.originalName);
			return (b.createdAt || 0) - (a.createdAt || 0);
		});
		return list;
	}, [files, query, fileFilter, sortBy]);

	const activeSelectionCount =
		tab === "rooms" ? selectedRooms.size : selectedFiles.size;
	const visibleItems = tab === "rooms" ? filteredRooms : filteredFiles;
	const allVisibleSelected =
		visibleItems.length > 0 &&
		visibleItems.every((item) =>
			tab === "rooms"
				? selectedRooms.has(item.slug)
				: selectedFiles.has(item.id),
		);

	const toggleSelectAllVisible = () => {
		if (tab === "rooms") {
			if (allVisibleSelected) {
				setSelectedRooms(new Set());
			} else {
				setSelectedRooms(new Set(filteredRooms.map((r) => r.slug)));
			}
		} else {
			if (allVisibleSelected) {
				setSelectedFiles(new Set());
			} else {
				setSelectedFiles(new Set(filteredFiles.map((f) => f.id)));
			}
		}
	};

	const selectEmptyRooms = () => {
		const empties = rooms
			.filter((r) => r.codeLength === 0 && r.filesCount === 0)
			.map((r) => r.slug);
		setSelectedRooms(new Set(empties));
		setTab("rooms");
	};

	return (
		<div className="bg-obsidian-pure min-h-screen px-4 py-6 sm:px-6 sm:py-7">
			<header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
				<Link to="/" className="transition hover:opacity-85">
					<Brand />
				</Link>
				<span className="truncate font-mono text-[11px] text-zinc-500 sm:text-xs">
					{stats.roomsCount} rooms • {stats.filesCount} files •{" "}
					{formatBytes(stats.totalBytes)}
				</span>
			</header>

			<main className="mx-auto mt-9 w-full max-w-6xl pb-24">
				<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
					<div>
						<h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
							Vault<span className="text-saffron-500">.</span>
						</h1>
						<p className="mt-0.5 text-xs text-zinc-500">
							Toggle the eye icon on any box to show or hide it on the public
							home page.
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						{tab === "rooms" && emptyRoomsCount > 0 && (
							<button
								onClick={selectEmptyRooms}
								className="rounded-xl border border-white/10 bg-[#0B0B0E] px-3 py-2 font-mono text-[11px] text-zinc-400 transition hover:border-saffron-500/40 hover:text-saffron-400"
							>
								Select empty ({emptyRoomsCount})
							</button>
						)}

						<select
							value={sortBy}
							onChange={(e) => setSortBy(e.target.value)}
							className="rounded-xl border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-300 focus:border-saffron-500/60 focus:outline-none"
						>
							<option value="newest">Newest</option>
							<option value="oldest">Oldest</option>
							<option value="size">Largest</option>
							<option value="name">Name A–Z</option>
						</select>

						<div className="relative w-full sm:w-56">
							<Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
							<input
								type="text"
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								placeholder="Search..."
								className="w-full rounded-xl border border-white/10 bg-[#0B0B0E] py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-600 focus:border-saffron-500/60 focus:outline-none"
							/>
						</div>
					</div>
				</div>

				{/* Storage Meter */}
				<div className="mt-6 rounded-2xl border border-white/10 bg-[#0B0B0F] p-4 sm:p-5">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
								Total Shares Space
							</span>
							<div className="mt-1 flex flex-wrap items-baseline gap-3">
								<span className="font-display text-2xl font-bold text-white">
									{formatBytes(stats.totalBytes)}
								</span>
								<span className="font-mono text-xs text-zinc-500">
									files {formatBytes(stats.uploadsBytes)} • rooms {formatBytes(stats.dataBytes)}
								</span>
							</div>
						</div>

						<div className="flex items-center gap-3">
							{stats.diskFreeBytes !== null && stats.diskTotalBytes ? (
								<div className="text-right font-mono text-xs">
									<p className="text-zinc-300">
										{formatBytes(stats.diskFreeBytes)}{" "}
										<span className="text-zinc-500">free on server</span>
									</p>
									<p className="text-[11px] text-zinc-600">
										of {formatBytes(stats.diskTotalBytes)} disk
									</p>
								</div>
							) : null}

							{files.length > 0 && (
								<button
									onClick={() => {
										setTab("files");
										setSortBy("size");
									}}
									className="rounded-xl border border-saffron-500/35 bg-saffron-500/10 px-3 py-2 font-mono text-[11px] font-semibold text-saffron-400 transition hover:bg-saffron-500/20"
								>
									Biggest files →
								</button>
							)}
						</div>
					</div>

					{stats.diskTotalBytes > 0 && stats.diskFreeBytes !== null && (() => {
						const diskUsed = Math.max(0, stats.diskTotalBytes - stats.diskFreeBytes);
						const diskUsedPct = Math.min(100, Math.round((diskUsed / stats.diskTotalBytes) * 100));
						const sharePct = Math.min(100, (stats.totalBytes / stats.diskTotalBytes) * 100);
						return (
							<div className="mt-3.5">
								<div className="relative h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
									<div
										style={{ width: `${diskUsedPct}%` }}
										className="h-full bg-zinc-700/70 transition-all duration-500"
										title={`Other server usage: ${diskUsedPct}%`}
									/>
									<div
										style={{ width: `${Math.max(sharePct, stats.totalBytes > 0 ? 0.8 : 0)}%` }}
										className="absolute left-0 top-0 h-full bg-saffron-500 transition-all duration-500"
										title={`codrop: ${formatBytes(stats.totalBytes)}`}
									/>
								</div>
								<div className="mt-1.5 flex justify-between font-mono text-[10px] text-zinc-600">
									<span>codrop shares ({sharePct.toFixed(2)}% of disk)</span>
									<span>{diskUsedPct}% total disk occupied</span>
								</div>
							</div>
						);
					})()}
				</div>

				{/* Tabs + Sub-filters */}
				<div className="mt-6 flex flex-wrap items-center justify-between gap-3">
					<div className="inline-flex rounded-full border border-white/[0.08] bg-[#0B0B0E] p-1">
						{[
							{ id: "rooms", label: `Rooms (${rooms.length})` },
							{ id: "files", label: `Files (${files.length})` },
						].map((item) => {
							const active = tab === item.id;
							return (
								<button
									key={item.id}
									onClick={() => {
										setTab(item.id);
										setConfirmBulk(false);
									}}
									className={`relative rounded-full px-4 py-1 text-xs font-semibold transition-colors ${
										active ? "text-black" : "text-zinc-400 hover:text-zinc-200"
									}`}
								>
									{active && (
										<motion.span
											layoutId="manage-tab-pill"
											transition={{
												type: "spring",
												stiffness: 450,
												damping: 32,
											}}
											className="absolute inset-0 rounded-full bg-saffron-500"
										/>
									)}
									<span className="relative z-10">{item.label}</span>
								</button>
							);
						})}
					</div>

					<div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
						{visibleItems.length > 0 && (
							<button
								onClick={toggleSelectAllVisible}
								className="mr-1 rounded-lg border border-white/[0.07] px-2.5 py-1 text-zinc-400 transition hover:border-saffron-500/40 hover:text-white"
							>
								{allVisibleSelected ? "unselect all" : "select all"}
							</button>
						)}

						{tab === "rooms"
							? [
									{ id: "all", label: "all" },
									{ id: "home", label: "on home" },
									{ id: "hidden", label: "hidden" },
									{ id: "empty", label: "empty" },
								].map((f) => (
									<button
										key={f.id}
										onClick={() => setRoomFilter(f.id)}
										className={`rounded-lg px-2.5 py-1 transition ${
											roomFilter === f.id
												? "bg-white/10 text-saffron-400"
												: "text-zinc-500 hover:text-zinc-300"
										}`}
									>
										{f.label}
									</button>
								))
							: [
									{ id: "all", label: "all" },
									{ id: "home", label: "on home" },
									{ id: "hidden", label: "hidden" },
									{ id: "images", label: "images" },
								].map((f) => (
									<button
										key={f.id}
										onClick={() => setFileFilter(f.id)}
										className={`rounded-lg px-2.5 py-1 transition ${
											fileFilter === f.id
												? "bg-white/10 text-saffron-400"
												: "text-zinc-500 hover:text-zinc-300"
										}`}
									>
										{f.label}
									</button>
								))}
					</div>
				</div>

				{/* Grid of Room & File Boxes */}
				<div className="mt-6">
					{loading ? (
						<p className="py-16 text-center font-mono text-xs text-zinc-600">
							Loading...
						</p>
					) : visibleItems.length === 0 ? (
						<div className="rounded-2xl border border-white/[0.06] bg-[#09090C] py-16 text-center font-mono text-xs text-zinc-600">
							Nothing matching your filter
						</div>
					) : (
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
							<AnimatePresence>
								{tab === "rooms"
									? filteredRooms.map((r) => {
											const checked = selectedRooms.has(r.slug);
											const confirming = confirmSingleId === `room:${r.slug}`;
											return (
												<motion.div
													key={r.slug}
													layout
													initial={{ opacity: 0, scale: 0.96 }}
													animate={{ opacity: 1, scale: 1 }}
													exit={{ opacity: 0, scale: 0.94 }}
													transition={{ duration: 0.18 }}
													className={`group flex flex-col justify-between rounded-2xl border p-4 shadow-lg transition ${
														checked
															? "border-saffron-500 bg-saffron-500/[0.06]"
															: "border-white/10 bg-[#0B0B0F] hover:border-saffron-500/40"
													}`}
												>
													<div>
														<div className="flex items-center justify-between gap-2">
															<div className="flex min-w-0 items-center gap-2.5">
																<BoxCheckbox
																	checked={checked}
																	onChange={() =>
																		setSelectedRooms((prev) => {
																			const next = new Set(prev);
																			if (next.has(r.slug)) next.delete(r.slug);
																			else next.add(r.slug);
																			return next;
																		})
																	}
																/>
																<Link
																	to={`/${r.slug}`}
																	className="truncate font-mono text-sm font-bold text-white transition hover:text-saffron-400"
																>
																	/{r.slug}
																</Link>
															</div>

															<span className="shrink-0 rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] font-medium text-saffron-400">
																{r.language}
															</span>
														</div>

														<Link
															to={`/${r.slug}`}
															className="mt-3 block rounded-xl border border-white/[0.05] bg-[#050507] p-3 transition group-hover:border-white/10"
														>
															<p className="line-clamp-3 min-h-[3.3rem] font-mono text-[11px] leading-relaxed text-zinc-400">
																{r.preview || (
																	<span className="text-zinc-700">
																		// empty room
																	</span>
																)}
															</p>
														</Link>

														{r.filesCount > 0 && (
															<div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-saffron-500/25 bg-saffron-500/[0.08] px-2.5 py-1 font-mono text-[10px] font-semibold text-saffron-400">
																<Paperclip className="h-3 w-3" />
																<span>
																	{r.filesCount} attached file
																	{r.filesCount > 1 ? "s" : ""}
																</span>
															</div>
														)}
													</div>

													<div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
														<span className="font-mono text-[11px] text-zinc-600">
															{timeAgo(r.updatedAt)}
														</span>

														<div className="flex items-center gap-1">
															<button
																onClick={() => handleToggleRoomEdit(r)}
																className={`rounded-lg p-1.5 transition ${
																	r.allowPublicEdit
																		? "bg-saffron-500/15 text-saffron-400 hover:bg-saffron-500/25"
																		: "text-zinc-600 hover:bg-white/[0.07] hover:text-zinc-300"
																}`}
																title={
																	r.allowPublicEdit
																		? "Public Read & Write (click to lock Read-Only)"
																		: "Public Read-Only (click to allow Read & Write)"
																}
															>
																{r.allowPublicEdit ? (
																	<Unlock className="h-3.5 w-3.5" />
																) : (
																	<Lock className="h-3.5 w-3.5" />
																)}
															</button>
															<button
																onClick={() => handleToggleRoomHome(r)}
																className={`rounded-lg p-1.5 transition ${
																	r.showOnHome
																		? "bg-saffron-500/15 text-saffron-400 hover:bg-saffron-500/25"
																		: "text-zinc-600 hover:bg-white/[0.07] hover:text-zinc-300"
																}`}
																title={
																	r.showOnHome
																		? "Shown on home (click to hide)"
																		: "Hidden from home (click to publish)"
																}
															>
																{r.showOnHome ? (
																	<Eye className="h-3.5 w-3.5" />
																) : (
																	<EyeOff className="h-3.5 w-3.5" />
																)}
															</button>
															<button
																onClick={() => copyUrl(`/${r.slug}`)}
																className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.07] hover:text-white"
																title="Copy URL"
															>
																<Copy className="h-3.5 w-3.5" />
															</button>
															<Link
																to={`/${r.slug}`}
																className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.07] hover:text-saffron-400"
																title="Open room"
															>
																<ArrowUpRight className="h-3.5 w-3.5" />
															</Link>
															<button
																onClick={() => handleDeleteRoom(r.slug)}
																className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
																	confirming
																		? "bg-red-500 text-white"
																		: "text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
																}`}
																title="Delete room"
															>
																{confirming ? (
																	"Sure?"
																) : (
																	<Trash2 className="h-3.5 w-3.5" />
																)}
															</button>
														</div>
													</div>
												</motion.div>
											);
										})
									: filteredFiles.map((f) => {
											const checked = selectedFiles.has(f.id);
											const confirming = confirmSingleId === `file:${f.id}`;
											const isImage = f.mimeType?.startsWith("image/");
											const ext = getFileExt(f.originalName);

											return (
												<motion.div
													key={f.id}
													layout
													initial={{ opacity: 0, scale: 0.96 }}
													animate={{ opacity: 1, scale: 1 }}
													exit={{ opacity: 0, scale: 0.94 }}
													transition={{ duration: 0.18 }}
													className={`group flex flex-col justify-between rounded-2xl border p-4 shadow-lg transition ${
														checked
															? "border-saffron-500 bg-saffron-500/[0.06]"
															: "border-white/10 bg-[#0B0B0F] hover:border-saffron-500/40"
													}`}
												>
													<div>
														<div className="flex items-center justify-between gap-2">
															<div className="flex min-w-0 items-center gap-2.5">
																<BoxCheckbox
																	checked={checked}
																	onChange={() =>
																		setSelectedFiles((prev) => {
																			const next = new Set(prev);
																			if (next.has(f.id)) next.delete(f.id);
																			else next.add(f.id);
																			return next;
																		})
																	}
																/>
																<Link
																	to={`/f/${f.id}`}
																	className="truncate text-sm font-bold text-white transition hover:text-saffron-400"
																>
																	{f.originalName}
																</Link>
															</div>

															<span className="shrink-0 font-mono text-[11px] font-semibold text-saffron-400">
																{formatBytes(f.size)}
															</span>
														</div>

														<Link
															to={`/f/${f.id}`}
															className="mt-3 flex h-24 items-center justify-center overflow-hidden rounded-xl border border-white/[0.06] bg-[#050507] transition group-hover:border-white/15"
														>
															{isImage ? (
																<img
																	src={`/api/files/${f.id}/raw`}
																	alt={f.originalName}
																	loading="lazy"
																	className="h-full w-full object-cover"
																/>
															) : (
																<div className="flex flex-col items-center gap-1">
																	<span className="rounded-lg border border-saffron-500/35 bg-saffron-500/10 px-3 py-1 font-mono text-xs font-bold tracking-wider text-saffron-400">
																		.{ext}
																	</span>
																	<span className="font-mono text-[10px] text-zinc-600">
																		{f.downloads || 0} download
																		{(f.downloads || 0) === 1 ? "" : "s"}
																	</span>
																</div>
															)}
														</Link>

														<p className="mt-2.5 truncate font-mono text-[11px] text-zinc-500">
															{f.roomSlug ? (
																<>
																	from{" "}
																	<Link
																		to={`/${f.roomSlug}`}
																		className="text-zinc-300 transition hover:text-saffron-400"
																	>
																		/{f.roomSlug}
																	</Link>
																</>
															) : (
																"direct drop"
															)}
															{isImage ? ` • ${f.downloads || 0} dl` : ""}
														</p>
													</div>

													<div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
														<span className="font-mono text-[11px] text-zinc-600">
															{timeAgo(f.createdAt)}
														</span>

														<div className="flex items-center gap-1">
															<button
																onClick={() => handleToggleFileHome(f)}
																className={`rounded-lg p-1.5 transition ${
																	f.showOnHome
																		? "bg-saffron-500/15 text-saffron-400 hover:bg-saffron-500/25"
																		: "text-zinc-600 hover:bg-white/[0.07] hover:text-zinc-300"
																}`}
																title={
																	f.showOnHome
																		? "Shown on home (click to hide)"
																		: "Hidden from home (click to publish)"
																}
															>
																{f.showOnHome ? (
																	<Eye className="h-3.5 w-3.5" />
																) : (
																	<EyeOff className="h-3.5 w-3.5" />
																)}
															</button>
															<button
																onClick={() => copyUrl(`/f/${f.id}`)}
																className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.07] hover:text-white"
																title="Copy share link"
															>
																<Copy className="h-3.5 w-3.5" />
															</button>
															<a
																href={`/api/files/${f.id}/download`}
																className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.07] hover:text-saffron-400"
																title="Download"
															>
																<Download className="h-3.5 w-3.5" />
															</a>
															<button
																onClick={() => handleDeleteFile(f.id)}
																className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
																	confirming
																		? "bg-red-500 text-white"
																		: "text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
																}`}
																title="Delete file"
															>
																{confirming ? (
																	"Sure?"
																) : (
																	<Trash2 className="h-3.5 w-3.5" />
																)}
															</button>
														</div>
													</div>
												</motion.div>
											);
										})}
							</AnimatePresence>
						</div>
					)}
				</div>
			</main>

			{/* Floating Bulk Action Bar */}
			<AnimatePresence>
				{activeSelectionCount > 0 && (
					<motion.div
						initial={{ opacity: 0, y: 20 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: 20 }}
						transition={{ type: "spring", stiffness: 420, damping: 30 }}
						className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-2xl border border-white/15 bg-[#101014]/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl sm:bottom-6 sm:gap-4 sm:px-5 sm:py-3"
					>
						<span className="font-mono text-xs font-semibold text-white">
							{activeSelectionCount} selected
						</span>
						<button
							onClick={() => {
								if (tab === "rooms") setSelectedRooms(new Set());
								else setSelectedFiles(new Set());
								setConfirmBulk(false);
							}}
							className="text-xs text-zinc-400 transition hover:text-white"
						>
							Clear
						</button>
						<button
							onClick={handleBulkDelete}
							className={`rounded-xl px-4 py-1.5 text-xs font-bold transition ${
								confirmBulk
									? "bg-red-500 text-white"
									: "bg-saffron-500 text-black hover:bg-saffron-400"
							}`}
						>
							{confirmBulk
								? `Confirm delete ${activeSelectionCount}?`
								: "Delete selected"}
						</button>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
