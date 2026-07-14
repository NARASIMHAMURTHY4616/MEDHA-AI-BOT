
from pymongo import MongoClient
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime
from config import Config

TITLE_MAX_LEN = 40


def _to_object_id(chat_id):
    """Safely convert a string id to ObjectId, returning None if invalid."""
    try:
        return ObjectId(chat_id)
    except (InvalidId, TypeError):
        return None


class MongoDB:
    def __init__(self):
        self.client = MongoClient(Config.MONGO_URI)

        # Explicitly select the database
        self.db = self.client[Config.DATABASE_NAME]

        self.chats = self.db["chats"]

    def create_chat(self):
        """Create a new empty chat with a default title."""
        now = datetime.now()

        chat = {
            "title": "New Chat",
            "created_at": now,
            "updated_at": now,
            "messages": []
        }

        result = self.chats.insert_one(chat)
        chat["_id"] = str(result.inserted_id)

        return chat

    def get_all_chats(self):
        """Return all chats sorted by newest first."""
        chats = []

        for chat in self.chats.find().sort("created_at", -1):
            chats.append({
                "_id": str(chat["_id"]),
                "title": chat.get("title") or "New Chat",
                "created_at": chat["created_at"],
                "updated_at": chat["updated_at"]
            })

        return chats

    def get_chat(self, chat_id):
        """Get a single chat by ID."""
        object_id = _to_object_id(chat_id)
        if object_id is None:
            return None

        chat = self.chats.find_one({"_id": object_id})

        if not chat:
            return None

        chat["_id"] = str(chat["_id"])
        return chat

    def add_message(self, chat_id, role, content):
        """Add a message to an existing chat.

        If this is the very first message in the chat and it was sent
        by the user, the chat title is automatically generated from it
        (trimmed to TITLE_MAX_LEN characters). AI responses never
        become the title.
        """
        object_id = _to_object_id(chat_id)
        if object_id is None:
            return False

        chat = self.chats.find_one({"_id": object_id})

        if not chat:
            return False

        update = {
            "$push": {
                "messages": {
                    "role": role,
                    "content": content
                }
            },
            "$set": {
                "updated_at": datetime.now()
            }
        }

        # Only the first user message becomes the chat title.
        if role == "user" and len(chat.get("messages", [])) == 0:
            update["$set"]["title"] = content.strip()[:TITLE_MAX_LEN]

        self.chats.update_one(
            {"_id": object_id},
            update
        )

        return True

    def rename_chat(self, chat_id, new_title):
        """Rename an existing chat."""
        object_id = _to_object_id(chat_id)
        if object_id is None:
            return False

        new_title = (new_title or "").strip()[:TITLE_MAX_LEN]
        if not new_title:
            return False

        result = self.chats.update_one(
            {"_id": object_id},
            {"$set": {
                "title": new_title,
                "updated_at": datetime.now()
            }}
        )

        return result.matched_count > 0

    def delete_chat(self, chat_id):
        """Delete a chat."""
        object_id = _to_object_id(chat_id)
        if object_id is None:
            return False

        result = self.chats.delete_one(
            {"_id": object_id}
        )

        return result.deleted_count > 0
