import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";

import { db } from "@/lib/firebase";

export type VaultItem = {
  title: string;
  url: string;
  type: string;
  category: string;
  tags: string[];
  notes: string;
  favorite: boolean;
  createdAt: number;
  metadata?: {
    description: string;
    favicon: string;
    image: string;
    domain: string;
  };
  ai?: {
  keywords: string[];
  summary: string;
};
};

function itemsCollection(userId: string) {
  return collection(db, "users", userId, "items");
}

export async function getItems(userId: string) {
  const itemsQuery = query(
    itemsCollection(userId),
    orderBy("createdAt", "desc")
  );

  const snapshot = await getDocs(itemsQuery);

  return snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data(),
  })) as (VaultItem & { id: string })[];
}

export async function createItem(
  userId: string,
  item: VaultItem
) {
  const document = await addDoc(
    itemsCollection(userId),
    item
  );

  return {
    id: document.id,
    ...item,
  };
}

export async function updateItem(
  userId: string,
  itemId: string,
  changes: Partial<VaultItem>
) {
  const itemReference = doc(
    db,
    "users",
    userId,
    "items",
    itemId
  );

  await updateDoc(itemReference, changes);
}

export async function removeItem(
  userId: string,
  itemId: string
) {
  const itemReference = doc(
    db,
    "users",
    userId,
    "items",
    itemId
  );

  await deleteDoc(itemReference);
}