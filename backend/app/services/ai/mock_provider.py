import hashlib
from typing import Dict, Any, Optional, List
from app.schemas.ai_generation import AIGenerationRequest
from app.services.ai.base import BaseAIProvider


class MockAIProvider(BaseAIProvider):
    """
    Deterministic mock provider for B11-A testing.
    Guarantees:
    - Never calls external APIs or network services.
    - Requires zero API keys or external secrets.
    - Produces valid, schema-compliant structures for all four content types.
    - Deterministic output for the same request inputs.
    """

    @property
    def provider_name(self) -> str:
        return "mock"

    @property
    def default_model(self) -> str:
        return "mock-academic-model-v1"

    def generate(
        self,
        request: AIGenerationRequest,
        context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        prompt = request.generation_prompt.strip()
        content_type = request.content_type

        # Generate deterministic content based on content_type
        if content_type == "mcq":
            content = self._generate_mcq(request, prompt)
        elif content_type == "assessment":
            content = self._generate_assessment(request, prompt)
        elif content_type == "activity":
            content = self._generate_activity(request, prompt)
        elif content_type == "learning_material":
            content = self._generate_learning_material(request, prompt)
        else:
            raise ValueError(f"Unsupported content type for mock generation: {content_type}")

        # Deterministic token count approximation based on prompt length
        prompt_tokens = len(prompt.split()) * 2 + 10
        completion_tokens = 150
        usage = {
            "promptTokens": prompt_tokens,
            "completionTokens": completion_tokens,
            "totalTokens": prompt_tokens + completion_tokens,
        }

        metadata = {
            "courseId": request.course_id,
            "contentType": content_type,
            "language": request.language or "English",
            "difficulty": request.difficulty or "intermediate",
            "bloomLevel": request.bloom_level or "Understand",
            "sourceDocumentCount": len(request.source_document_ids or []),
        }
        if context and context.get("grounded_context"):
            metadata["ragContextReceived"] = True
            metadata["ragContextLength"] = len(context["grounded_context"])

        return {
            "content": content,
            "metadata": metadata,
            "warnings": [],
            "provider": self.provider_name,
            "model": self.default_model,
            "usage": usage,
        }

    def _generate_mcq(self, request: AIGenerationRequest, prompt: str) -> Dict[str, Any]:
        marks = request.marks or 1
        q_count = request.question_count or 1

        if q_count > 1:
            questions: List[Dict[str, Any]] = []
            for i in range(q_count):
                q_num = i + 1
                questions.append({
                    "id": f"q_mcq_{q_num}",
                    "questionId": f"q_mcq_{q_num}",
                    "question": f"Regarding {prompt}: what is the key concept in subtopic {q_num}?",
                    "options": [
                        {"id": "A", "text": f"Primary canonical principle for {prompt}"},
                        {"id": "B", "text": f"Secondary contrasting factor for {prompt}"},
                        {"id": "C", "text": f"Alternate non-applicable assertion for {prompt}"},
                        {"id": "D", "text": f"Historical background note for {prompt}"},
                    ],
                    "correctOptionId": "A",
                    "explanation": f"Option A directly addresses the core definition of {prompt}.",
                    "marks": marks,
                    "questionType": "mcq",
                })
            return {"questions": questions}

        # Single direct MCQ
        return {
            "question": f"Which of the following best describes {prompt}?",
            "options": [
                {"id": "A", "text": f"Primary foundational principle of {prompt}"},
                {"id": "B", "text": f"Secondary contrasting element of {prompt}"},
                {"id": "C", "text": f"Common misconception regarding {prompt}"},
                {"id": "D", "text": f"Unrelated computational hypothesis for {prompt}"},
            ],
            "correctOptionId": "A",
            "explanation": f"Option A accurately reflects the standard academic definition of {prompt}.",
            "marks": marks,
        }

    def _generate_assessment(self, request: AIGenerationRequest, prompt: str) -> Dict[str, Any]:
        count = request.question_count or 3
        marks_each = request.marks or 5
        duration = request.duration_minutes or (count * 15)

        questions: List[Dict[str, Any]] = []
        for i in range(count):
            q_num = i + 1
            questions.append({
                "id": f"q_assess_{q_num}",
                "questionId": f"q_assess_{q_num}",
                "question": f"Question {q_num}: Analyze the impact and applications of {prompt}.",
                "marks": marks_each,
                "questionType": "short_answer",
                "correctAnswer": f"Comprehensive model answer explaining {prompt} for question {q_num}.",
                "explanation": f"Assessment rubric evaluates clarity, accuracy, and completeness regarding {prompt}.",
                "bloomLevel": request.bloom_level or "Analyze",
                "difficulty": request.difficulty or "intermediate",
            })

        total_marks = sum(q["marks"] for q in questions)

        return {
            "title": f"Assessment: {prompt}",
            "description": f"Evaluation of student understanding in {prompt}.",
            "instructions": "Answer all questions clearly with structured explanations.",
            "questions": questions,
            "totalMarks": total_marks,
            "durationMinutes": duration,
        }

    def _generate_activity(self, request: AIGenerationRequest, prompt: str) -> Dict[str, Any]:
        duration = request.duration_minutes or 45
        return {
            "title": f"Laboratory Activity: {prompt}",
            "description": f"Hands-on exploratory lab session covering {prompt}.",
            "instructions": "Follow the numbered procedure sequentially and document your findings.",
            "activityType": "hands_on_lab",
            "estimatedMinutes": duration,
            "objectives": [
                f"Demonstrate working knowledge of {prompt}",
                f"Apply experimental methods to analyze outcomes in {prompt}",
                f"Synthesize conclusions from experimental data for {prompt}",
            ],
            "steps": [
                f"Step 1: Set up the working environment and review prerequisites for {prompt}.",
                f"Step 2: Formulate test hypotheses and execute procedures for {prompt}.",
                f"Step 3: Collect metrics, verify accuracy, and compare results.",
                f"Step 4: Formulate conclusions and prepare final lab submission.",
            ],
        }

    def _generate_learning_material(self, request: AIGenerationRequest, prompt: str) -> Dict[str, Any]:
        duration = request.duration_minutes or 30
        return {
            "title": f"Comprehensive Guide to {prompt}",
            "description": f"Structured pedagogical reading and lecture notes for {prompt}.",
            "materialType": "lecture_notes",
            "content": (
                f"# Study Notes: {prompt}\n\n"
                f"## 1. Overview\n"
                f"This module provides a detailed introduction to {prompt}. "
                f"Students will explore theoretical foundations, operational mechanics, and standard applications.\n\n"
                f"## 2. Core Principles\n"
                f"- Foundational concept and domain relevance of {prompt}.\n"
                f"- Analytical formulation and standard theorems.\n"
                f"- Key definitions and terminology.\n\n"
                f"## 3. Practical Implications\n"
                f"Understanding {prompt} enables faculty and learners to bridge theoretical concepts with real-world problem solving."
            ),
            "learningObjectives": [
                f"Define and explain key concepts in {prompt}",
                f"Identify typical problems and application domains of {prompt}",
                f"Evaluate comparative methodologies within {prompt}",
            ],
            "estimatedMinutes": duration,
        }
