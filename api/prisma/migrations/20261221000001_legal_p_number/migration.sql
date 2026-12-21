-- Legal proceedings now carry two case numbers: C.nr. (legal_case_number, existing) and P.nr. (new, optional)
ALTER TABLE "legal_proceedings" ADD COLUMN "legal_case_number_p" VARCHAR(100);
